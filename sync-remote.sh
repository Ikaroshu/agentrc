#!/usr/bin/env bash
# Sync tracked Codex, Claude Code, Antigravity, and pi settings to a remote machine.

set -euo pipefail

REMOTE="${1:?Usage: $0 <ssh-host>}"
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

"$ROOT_DIR/codex/sync-remote.sh" "$REMOTE"
"$ROOT_DIR/claude/sync-remote.sh" "$REMOTE"
"$ROOT_DIR/agy/sync-remote.sh" "$REMOTE"
"$ROOT_DIR/pi/sync-remote.sh" "$REMOTE"
