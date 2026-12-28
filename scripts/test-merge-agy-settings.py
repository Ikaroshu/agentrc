#!/usr/bin/env python3

import json
import subprocess
import sys
import tempfile
from pathlib import Path


ROOT_DIR = Path(__file__).resolve().parents[1]
MERGE_SCRIPT = ROOT_DIR / "scripts" / "merge-agy-settings.py"


def run_merge(directory: Path, machine_text: str, repo_text: str, *, home: str | None = None) -> dict:
    machine = directory / "machine.json"
    repo = directory / "repo.json"
    machine.write_text(machine_text)
    repo.write_text(repo_text)
    cmd = [sys.executable, str(MERGE_SCRIPT)]
    if home is not None:
        cmd.extend(["--home", home])
    cmd.extend([str(machine), str(repo)])
    output = subprocess.run(
        cmd,
        check=True,
        text=True,
        capture_output=True,
    ).stdout
    return json.loads(output)


def main() -> None:
    machine = {
        "model": "Gemini Helium (Medium)",
        "altScreenMode": "always",
        "trustedWorkspaces": ["/Users/shu/Projects/agentrc"],
        "permissions": {
            "allow": ["command(git status)", "read_file(/remote/home/.duckdb)"],
            "deny": ["command(sudo)"],
        },
        "statusLine": {"type": "command", "command": "legacy", "padding": 1},
    }
    repo = {
        "model": "Gemini Neon (High)",
        "agentMode": "auto",
        "permissions": {
            "allow": [
                "command(git status)",
                "read_file(~/.duckdb)",
                "read_file(~/.local/share/direnv)",
                "write_file(~/tmp)",
                "command(gh)",
            ]
        },
        "statusLine": {"type": "command", "command": "bash ~/.gemini/antigravity-cli/statusline.sh"},
    }
    expected = {
        "model": "Gemini Neon (High)",
        "agentMode": "auto",
        "altScreenMode": "always",
        "trustedWorkspaces": ["/Users/shu/Projects/agentrc"],
        "permissions": {
            "allow": [
                "command(git status)",
                "read_file(/remote/home/.duckdb)",
                "read_file(/remote/home/.local/share/direnv)",
                "write_file(/remote/home/tmp)",
                "command(gh)",
            ],
            "deny": ["command(sudo)"],
        },
        "statusLine": {
            "type": "command",
            "command": "bash ~/.gemini/antigravity-cli/statusline.sh",
            "padding": 1,
        },
    }
    expected_fresh = {
        "model": "Gemini Neon (High)",
        "agentMode": "auto",
        "permissions": {
            "allow": [
                "command(git status)",
                "read_file(/remote/home/.duckdb)",
                "read_file(/remote/home/.local/share/direnv)",
                "write_file(/remote/home/tmp)",
                "command(gh)",
            ]
        },
        "statusLine": {"type": "command", "command": "bash ~/.gemini/antigravity-cli/statusline.sh"},
    }

    with tempfile.TemporaryDirectory() as directory:
        merged = run_merge(Path(directory), json.dumps(machine), json.dumps(repo), home="/remote/home/")
        if merged != expected:
            raise SystemExit(f"unexpected merge result: {merged}")
        if run_merge(Path(directory), "", json.dumps(repo), home="/remote/home") != expected_fresh:
            raise SystemExit("missing machine settings should yield the expanded repository baseline")

    print("Antigravity settings merge test passed.")


if __name__ == "__main__":
    main()
