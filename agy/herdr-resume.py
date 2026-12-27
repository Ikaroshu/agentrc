#!/usr/bin/env python3
"""Report this Antigravity CLI session's resume command to its terminal (OSC 7577) so herdr-core restores it after a restart."""

import base64
import hashlib
import os
import subprocess
import sys
import time


def b64(text: str) -> str:
    return base64.b64encode(text.encode()).decode()


def agent_process() -> tuple[int, str] | None:
    pid = os.getppid()
    seen: set[int] = set()
    while pid > 1 and pid not in seen:
        seen.add(pid)
        out = subprocess.run(
            ["ps", "-o", "ppid=,tty=,comm=", "-p", str(pid)],
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        if not out:
            return None
        ppid, tty, command = out.split(None, 2)
        if os.path.basename(command.strip()) == "agy":
            return (pid, tty) if tty and tty != "??" else None
        pid = int(ppid)
    return None


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(f"Usage: {sys.argv[0]} <conversation-id> <cwd>")

    conversation_id, cwd = sys.argv[1], sys.argv[2]
    token = os.environ.get("OSC7577_TOKEN")
    if not token or not conversation_id or not cwd:
        return

    found = agent_process()
    if found is None:
        return
    pid, tty = found

    argv = ",".join(map(b64, ["agy", "--resume", conversation_id]))
    body = f"pid={pid}:time={int(time.time())}:argv={argv}:cwd={b64(cwd)}"
    mac = hashlib.sha256(f"{body}:{token}".encode()).hexdigest()
    with open(f"/dev/{tty}", "w") as terminal:
        terminal.write(f"\x1b]7577;{body}:mac={mac}\x1b\\")


if __name__ == "__main__":
    main()
