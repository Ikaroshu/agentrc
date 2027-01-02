#!/usr/bin/env python3

from __future__ import annotations

import importlib.util
import json
import os
import signal
import socket
import stat
import subprocess
import sys
import tempfile
import threading
import time
from http.client import HTTPResponse
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parents[1]
SERVE_PATH = ROOT_DIR / "agy" / "skills" / "research" / "serve.py"


def load_serve_module() -> Any:
    spec = importlib.util.spec_from_file_location("research_serve", SERVE_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def http_exchange(serve: Any, study_dir: Path, raw_request: bytes) -> tuple[int, dict[str, str], bytes]:
    """Run one real HTTP request against StudyRequestHandler over an in-memory socketpair."""
    server_sock, client_sock = socket.socketpair()
    root = study_dir.resolve()
    dummy_server = type("DummyServer", (), {"server_name": "localhost", "server_port": 0})()
    err: list[BaseException] = []

    def handle() -> None:
        try:
            serve.StudyRequestHandler(server_sock, ("127.0.0.1", 0), dummy_server, study_root=root)
        except BaseException as exc:  # pragma: no cover - surfaced in assertion below
            err.append(exc)
        finally:
            server_sock.close()

    thread = threading.Thread(target=handle)
    thread.start()
    try:
        client_sock.sendall(raw_request)
        client_sock.shutdown(socket.SHUT_WR)
        response = HTTPResponse(client_sock)
        response.begin()
        body = response.read()
        headers = {k.lower(): v for k, v in response.getheaders()}
        return response.status, headers, body
    finally:
        client_sock.close()
        thread.join(timeout=5)
        assert not err, f"Handler raised unexpectedly: {err[0]}"


def write_fake_tailscale(directory: Path, name: str, payload: dict[str, Any] | None, *, exit_code: int = 0) -> Path:
    script = directory / name
    if payload is None:
        script.write_text(f"#!/bin/sh\nexit {exit_code}\n")
    else:
        script.write_text(f"#!/bin/sh\ncat <<'EOF'\n{json.dumps(payload)}\nEOF\nexit {exit_code}\n")
    script.chmod(script.stat().st_mode | stat.S_IXUSR)
    return script


def test_tailscale_detection(serve: Any, tmp: Path) -> None:
    magic = write_fake_tailscale(
        tmp,
        "ts-magic",
        {
            "BackendState": "Running",
            "Self": {
                "DNSName": "shus-macbook-pro.tail0b74b7.ts.net.",
                "TailscaleIPs": ["fd7a:115c::1", "100.93.6.122"],
            },
            "CurrentTailnet": {"MagicDNSEnabled": True},
        },
    )
    assert serve.detect_tailscale_address(str(magic)) == ("100.93.6.122", "shus-macbook-pro")

    no_dns = write_fake_tailscale(
        tmp,
        "ts-nodns",
        {
            "BackendState": "Running",
            "Self": {"DNSName": "box.tail.ts.net.", "TailscaleIPs": ["100.64.0.9"]},
            "CurrentTailnet": {"MagicDNSEnabled": False},
        },
    )
    assert serve.detect_tailscale_address(str(no_dns)) == ("100.64.0.9", "100.64.0.9")

    stopped = write_fake_tailscale(
        tmp,
        "ts-stopped",
        {"BackendState": "Stopped", "Self": {"TailscaleIPs": ["100.64.0.9"]}},
    )
    assert serve.detect_tailscale_address(str(stopped)) == ("127.0.0.1", "127.0.0.1")

    failing = write_fake_tailscale(tmp, "ts-fail", None, exit_code=1)
    assert serve.detect_tailscale_address(str(failing)) == ("127.0.0.1", "127.0.0.1")

    assert serve.detect_tailscale_address(str(tmp / "nonexistent-tailscale")) == ("127.0.0.1", "127.0.0.1")


def test_http_serving_and_guards(serve: Any, tmp: Path) -> None:
    outside = tmp / "secret.txt"
    outside.write_text("top-secret")

    study = tmp / "study"
    (study / "01_q").mkdir(parents=True)
    (study / "study.html").write_text("<h1>Study</h1>")
    (study / "01_q" / "notes.html").write_text("<p>Notes</p>")
    (study / ".hidden").write_text("hidden")
    (study / "01_q" / ".secret").write_text("nested-hidden")
    (study / "escape.txt").symlink_to(outside)

    status, headers, _ = http_exchange(serve, study, b"GET / HTTP/1.1\r\nHost: test\r\n\r\n")
    assert status == 302, f"expected 302 redirect at /, got {status}"
    assert headers.get("location") == "/study.html"
    assert headers.get("cache-control") == "no-store"

    status, headers, body = http_exchange(serve, study, b"GET /study.html HTTP/1.1\r\nHost: test\r\n\r\n")
    assert status == 200 and body == b"<h1>Study</h1>"
    assert headers.get("cache-control") == "no-store"

    status, headers, body = http_exchange(serve, study, b"GET /01_q/notes.html HTTP/1.1\r\nHost: test\r\n\r\n")
    assert status == 200 and body == b"<p>Notes</p>"
    assert headers.get("cache-control") == "no-store"

    for blocked in ("/.hidden", "/01_q/.secret", "/%2e%2e/secret.txt", "/escape.txt"):
        status, _, _ = http_exchange(serve, study, f"GET {blocked} HTTP/1.1\r\nHost: test\r\n\r\n".encode())
        assert status == 403, f"expected 403 for {blocked}, got {status}"


def test_concurrent_ephemeral_ports(serve: Any, tmp: Path) -> None:
    study_a = tmp / "a"
    study_b = tmp / "b"
    study_a.mkdir()
    study_b.mkdir()
    srv_a = serve.make_server(study_a, "127.0.0.1", 0)
    srv_b = serve.make_server(study_b, "127.0.0.1", 0)
    try:
        port_a = srv_a.server_address[1]
        port_b = srv_b.server_address[1]
        assert port_a > 0 and port_b > 0 and port_a != port_b
    finally:
        srv_a.server_close()
        srv_b.server_close()


def test_parent_exit_and_sighup(serve: Any, tmp: Path) -> None:
    study = tmp / "lifecycle"
    study.mkdir()
    (study / "study.html").write_text("<h1>Lifecycle</h1>")

    assert serve.pid_is_alive(os.getpid())
    ancestors = serve.collect_ancestor_pids()
    if os.getppid() > 1:
        assert ancestors and ancestors[0] == os.getppid()

    # Spawn a middle process that starts serve_study and then exits without killing it.
    launcher = (
        "import importlib.util, subprocess, sys; "
        f"spec = importlib.util.spec_from_file_location('s', {str(SERVE_PATH)!r}); "
        "child = subprocess.Popen("
        "[sys.executable, '-c', "
        f"\"import importlib.util; from pathlib import Path; "
        f"spec = importlib.util.spec_from_file_location('s', {str(SERVE_PATH)!r}); "
        "m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); "
        f"m.serve_study(Path({str(study)!r}), bind_ip='127.0.0.1', poll_interval_s=0.05)\"], "
        "stdout=subprocess.PIPE, text=True); "
        "url = child.stdout.readline().strip(); "
        "print(f'{child.pid} {url}', flush=True)"
    )
    out = subprocess.run([sys.executable, "-c", launcher], check=True, capture_output=True, text=True).stdout.strip()
    child_pid_str, url = out.split(" ", 1)
    child_pid = int(child_pid_str)
    assert url.startswith("http://127.0.0.1:") and url.endswith("/study.html")

    deadline = time.monotonic() + 3.0
    while time.monotonic() < deadline and serve.pid_is_alive(child_pid):
        time.sleep(0.05)
    assert not serve.pid_is_alive(child_pid), f"orphaned serve.py (pid {child_pid}) did not exit after parent died"

    if hasattr(signal, "SIGHUP"):
        proc = subprocess.Popen(
            [
                sys.executable,
                "-c",
                (
                    "import importlib.util; from pathlib import Path; "
                    f"spec = importlib.util.spec_from_file_location('s', {str(SERVE_PATH)!r}); "
                    "m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); "
                    f"m.serve_study(Path({str(study)!r}), bind_ip='127.0.0.1', poll_interval_s=0.5)"
                ),
            ],
            stdout=subprocess.PIPE,
            text=True,
        )
        try:
            assert proc.stdout is not None
            hup_url = proc.stdout.readline().strip()
            assert hup_url.startswith("http://127.0.0.1:")
            proc.send_signal(signal.SIGHUP)
            assert proc.wait(timeout=3) == 0
        finally:
            if proc.poll() is None:
                proc.kill()
                proc.wait(timeout=3)


def main() -> None:
    serve = load_serve_module()
    with tempfile.TemporaryDirectory() as raw_tmp:
        tmp = Path(raw_tmp)
        test_tailscale_detection(serve, tmp)
        test_http_serving_and_guards(serve, tmp)
        test_concurrent_ephemeral_ports(serve, tmp)
        test_parent_exit_and_sighup(serve, tmp)


if __name__ == "__main__":
    main()
