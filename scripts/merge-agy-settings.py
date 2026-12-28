#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

_FILE_RULE_RE = re.compile(r"^(read_file|write_file)\(~(/.*)?\)$")
_PERMISSION_LISTS = ("allow", "ask", "deny")


def expand_permission_rule(rule: str, home: str) -> str:
    match = _FILE_RULE_RE.match(rule)
    if not match:
        return rule
    action, suffix = match.groups()
    base = home.rstrip("/") or "/"
    if base == "/":
        return f"{action}({suffix or '/'})"
    return f"{action}({base}{suffix or ''})"


def expand_repo_settings(repo: dict[str, Any], home: str) -> dict[str, Any]:
    permissions = repo.get("permissions")
    if not isinstance(permissions, dict):
        return repo
    expanded_permissions = dict(permissions)
    for key in _PERMISSION_LISTS:
        rules = expanded_permissions.get(key)
        if isinstance(rules, list):
            expanded_permissions[key] = [
                expand_permission_rule(item, home) if isinstance(item, str) else item for item in rules
            ]
    return {**repo, "permissions": expanded_permissions}


def merge_settings(machine: dict[str, Any], repo: dict[str, Any], *, home: str | None = None) -> dict[str, Any]:
    if home is not None:
        repo = expand_repo_settings(repo, home)
    merged = dict(machine)
    for key, value in repo.items():
        current = merged.get(key)
        if isinstance(value, dict) and isinstance(current, dict):
            merged[key] = merge_settings(current, value)
        elif isinstance(value, list) and isinstance(current, list):
            merged[key] = current + [item for item in value if item not in current]
        else:
            merged[key] = value
    return merged


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge machine and repository Antigravity CLI settings.")
    parser.add_argument("machine", type=Path, help="Path to existing machine settings.json")
    parser.add_argument("repo", type=Path, help="Path to repository baseline settings.json")
    parser.add_argument(
        "--home",
        default=None,
        help="Target user's home directory for expanding ~ in file permission rules (defaults to current HOME).",
    )
    args = parser.parse_args()

    machine_text = args.machine.read_text()
    machine = json.loads(machine_text) if machine_text.strip() else {}
    repo = json.loads(args.repo.read_text())
    home = args.home if args.home is not None else str(Path.home())
    sys.stdout.write(json.dumps(merge_settings(machine, repo, home=home), indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
