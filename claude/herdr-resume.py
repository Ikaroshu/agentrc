#!/usr/bin/env python3
"""Report this Claude session's resume command to its terminal (OSC 7577) so herdr-core restores it after a restart."""

import base64
import hashlib
import json
import os
import subprocess
import sys
import time


def b64(text: str) -> str:
    return base64.b64encode(text.encode()).decode()


def agent_process() -> tuple[int, str]:
    pid = os.getppid()
    while True:
        ppid, tty, command = subprocess.run(
            ["ps", "-o", "ppid=,tty=,comm=", "-p", str(pid)], capture_output=True, text=True, check=True
        ).stdout.split(None, 2)
        # Codex runs hooks under an app-server child that has no terminal.
        if os.path.basename(command.strip()) == "claude" and tty != "??":
            return pid, tty
        pid = int(ppid)


event = json.load(sys.stdin)
token = os.environ.get("OSC7577_TOKEN")
if token and not event.get("agent_id"):
    pid, tty = agent_process()
    argv = ",".join(map(b64, ['claude', '--resume', event['session_id']]))
    body = f"pid={pid}:time={int(time.time())}:argv={argv}:cwd={b64(event['cwd'])}"
    mac = hashlib.sha256(f"{body}:{token}".encode()).hexdigest()
    with open(f"/dev/{tty}", "w") as terminal:
        terminal.write(f"\x1b]7577;{body}:mac={mac}\x1b\\")
