#!/usr/bin/env bash
# Sync tracked Codex, Claude Code, and Antigravity settings to a remote machine.
# pi runs against LocalLLM on this Mac only and is not synced remotely.

set -euo pipefail

REMOTE="${1:?Usage: $0 <ssh-host>}"
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

"$ROOT_DIR/codex/sync-remote.sh" "$REMOTE"
"$ROOT_DIR/claude/sync-remote.sh" "$REMOTE"
"$ROOT_DIR/agy/sync-remote.sh" "$REMOTE"
