#!/usr/bin/env python3
"""Serve a research study directory on an ephemeral Tailscale (or localhost) port."""

from __future__ import annotations

import argparse
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import threading
from urllib.parse import unquote, urlsplit

_MACOS_TAILSCALE = "/Applications/Tailscale.app/Contents/MacOS/Tailscale"


def detect_tailscale_address(tailscale_cmd: str = "tailscale") -> tuple[str, str]:
    """Return (bind_ip, display_host) from Tailscale, falling back to localhost."""
    candidates = [tailscale_cmd]
    if tailscale_cmd == "tailscale" and sys.platform == "darwin":
        candidates.append(_MACOS_TAILSCALE)

    raw = None
    for cmd in candidates:
        try:
            proc = subprocess.run(
                [cmd, "status", "--self", "--json"],
                capture_output=True,
                text=True,
                timeout=3,
                check=False,
            )
        except (FileNotFoundError, OSError, subprocess.SubprocessError):
            continue
        if proc.returncode == 0 and proc.stdout.strip():
            raw = proc.stdout
            break

    if not raw:
        return ("127.0.0.1", "127.0.0.1")

    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return ("127.0.0.1", "127.0.0.1")

    if data.get("BackendState") != "Running":
        return ("127.0.0.1", "127.0.0.1")

    self_info = data.get("Self") or {}
    ipv4 = None
    for addr in self_info.get("TailscaleIPs") or []:
        try:
            if ipaddress.ip_address(addr).version == 4:
                ipv4 = addr
                break
        except ValueError:
            continue

    if not ipv4:
        return ("127.0.0.1", "127.0.0.1")

    magic_dns = bool((data.get("CurrentTailnet") or {}).get("MagicDNSEnabled"))
    dns_name = (self_info.get("DNSName") or "").rstrip(".")
    display_host = dns_name.split(".", 1)[0] if magic_dns and dns_name else ipv4
    return (ipv4, display_host)


def pid_is_alive(pid: int) -> bool:
    """Return True if process pid still exists."""
    if pid <= 0:
        return False
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def collect_ancestor_pids(start_pid: int | None = None) -> list[int]:
    """Return owning ancestor PIDs (> 1) starting at start_pid (default: current PPID)."""
    pid = os.getppid() if start_pid is None else start_pid
    if pid <= 1:
        return []

    ppid_map: dict[int, int] = {}
    try:
        proc = subprocess.run(
            ["ps", "-axo", "pid=,ppid="],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        if proc.returncode == 0:
            for line in proc.stdout.splitlines():
                parts = line.split()
                if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
                    ppid_map[int(parts[0])] = int(parts[1])
    except (FileNotFoundError, OSError, subprocess.SubprocessError):
        pass

    ancestors: list[int] = []
    seen: set[int] = set()
    curr = pid
    while curr > 1 and curr not in seen:
        seen.add(curr)
        ancestors.append(curr)
        curr = ppid_map.get(curr, 0)
    return ancestors


class StudyRequestHandler(SimpleHTTPRequestHandler):
    """Serve static study files with no-store caching and dotfile/escape protection."""

    def __init__(self, *args: object, study_root: Path, **kwargs: object) -> None:
        self._study_root = study_root
        super().__init__(*args, directory=str(study_root), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        return

    def send_head(self):  # type: ignore[override]
        raw_path = unquote(urlsplit(self.path).path)
        if raw_path in ("", "/") and (self._study_root / "study.html").is_file():
            self.send_response(HTTPStatus.FOUND)
            self.send_header("Location", "/study.html")
            self.end_headers()
            return None

        segments = [seg for seg in raw_path.split("/") if seg]
        if any(seg.startswith(".") for seg in segments):
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return None

        target = Path(self.translate_path(self.path)).resolve()
        if not target.is_relative_to(self._study_root):
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return None

        return super().send_head()


def make_server(study_dir: Path, bind_ip: str, port: int = 0) -> ThreadingHTTPServer:
    """Create a ThreadingHTTPServer scoped strictly to study_dir."""
    root = study_dir.resolve()
    if not root.is_dir():
        raise ValueError(f"Study directory does not exist: {study_dir}")
    handler = partial(StudyRequestHandler, study_root=root)
    return ThreadingHTTPServer((bind_ip, port), handler)


def serve_study(
    study_dir: Path,
    *,
    bind_ip: str | None = None,
    display_host: str | None = None,
    port: int = 0,
    poll_interval_s: float = 2.0,
) -> None:
    """Bind, print the study URL immediately, and serve until terminated or orphaned."""
    initial_ppid = os.getppid()
    if initial_ppid <= 1:
        raise SystemExit(
            "serve.py: parent process already exited; run as a session background task without detaching."
        )
    ancestors = collect_ancestor_pids(initial_ppid)

    if bind_ip is None:
        detected_ip, detected_host = detect_tailscale_address()
        bind_ip = detected_ip
        host = display_host or detected_host
    else:
        host = display_host or bind_ip

    server = make_server(study_dir, bind_ip, port)
    actual_port = server.server_address[1]
    stop_event = threading.Event()

    def _trigger_shutdown() -> None:
        if not stop_event.is_set():
            stop_event.set()
            threading.Thread(target=server.shutdown, daemon=True).start()

    def _handle_signal(_signum: int, _frame: object) -> None:
        _trigger_shutdown()

    signal.signal(signal.SIGTERM, _handle_signal)
    if hasattr(signal, "SIGHUP"):
        signal.signal(signal.SIGHUP, _handle_signal)

    def _watch_ancestors() -> None:
        while not stop_event.wait(poll_interval_s):
            if os.getppid() != initial_ppid or any(not pid_is_alive(pid) for pid in ancestors):
                _trigger_shutdown()
                return

    watcher = threading.Thread(target=_watch_ancestors, daemon=True)
    watcher.start()

    print(f"http://{host}:{actual_port}/study.html", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_event.set()
        server.server_close()


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Serve a research study folder for the current session.")
    parser.add_argument("study_dir", type=Path, help="Path to the study workspace directory.")
    parser.add_argument("--bind", dest="bind_ip", default=None, help="Override bind IP (default: Tailscale IPv4 or 127.0.0.1).")
    parser.add_argument("--host", dest="display_host", default=None, help="Override hostname shown in the printed URL.")
    parser.add_argument("--port", type=int, default=0, help="Port to bind (default: 0 for an ephemeral free port).")
    args = parser.parse_args(argv)
    serve_study(args.study_dir, bind_ip=args.bind_ip, display_host=args.display_host, port=args.port)


if __name__ == "__main__":
    main()
