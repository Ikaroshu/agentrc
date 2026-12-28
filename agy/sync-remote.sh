#!/usr/bin/env bash
# Sync active Antigravity settings, subagents, instructions, and skills to a remote machine.
# Machine-specific remote settings are preserved by merging them with the portable source.

set -euo pipefail

REMOTE="${1:?Usage: $0 <ssh-host>}"
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$REPO_DIR/.." && pwd)"
REMOTE_SETTINGS_FILE="$(mktemp)"

cleanup() {
  rm -f "$REMOTE_SETTINGS_FILE"
}
trap cleanup EXIT

SKILLS=()
REMOTE_DIRS="~/.gemini/config/agents ~/.gemini/antigravity-cli"
LINKED_TARGETS="~/.gemini/config/AGENTS.md ~/.gemini/antigravity-cli/statusline.sh ~/.gemini/antigravity-cli/herdr-resume.py"
for agent_file in "$REPO_DIR"/agents/*.md; do
  LINKED_TARGETS+=" ~/.gemini/config/agents/${agent_file##*/}"
done
for skill_dir in "$REPO_DIR"/skills/*; do
  if [ -f "$skill_dir/SKILL.md" ]; then
    skill="${skill_dir##*/}"
    SKILLS+=("$skill")
    REMOTE_DIRS+=" ~/.gemini/config/skills/$skill"
    LINKED_TARGETS+=" ~/.gemini/config/skills/$skill"
  fi
done

# Replace links left by a local ./install.sh, so copies never write into that machine's checkout.
ssh "$REMOTE" "for target in $LINKED_TARGETS; do if [ -L \"\$target\" ]; then rm \"\$target\"; fi; done && mkdir -p $REMOTE_DIRS"

scp -q "$REPO_DIR/AGENTS.md" "$REMOTE:~/.gemini/config/AGENTS.md"
scp -q "$REPO_DIR/statusline.sh" "$REMOTE:~/.gemini/antigravity-cli/statusline.sh"
scp -q "$REPO_DIR/herdr-resume.py" "$REMOTE:~/.gemini/antigravity-cli/herdr-resume.py"
for agent_file in "$REPO_DIR"/agents/*.md; do
  scp -q "$agent_file" "$REMOTE:~/.gemini/config/agents/${agent_file##*/}"
done

for skill in "${SKILLS[@]}"; do
  scp -rq "$REPO_DIR/skills/$skill" "$REMOTE:~/.gemini/config/skills/"
done
REMOTE_HOME="$(ssh "$REMOTE" 'printf %s "$HOME"')"
if [ -z "$REMOTE_HOME" ]; then
  echo "Failed to determine remote HOME on $REMOTE" >&2
  exit 1
fi
ssh "$REMOTE" 'cat ~/.gemini/antigravity-cli/settings.json 2>/dev/null || true' >"$REMOTE_SETTINGS_FILE"
python3 "$ROOT_DIR/scripts/merge-agy-settings.py" --home "$REMOTE_HOME" "$REMOTE_SETTINGS_FILE" "$REPO_DIR/settings.json" \
  | ssh "$REMOTE" 'cat > ~/.gemini/antigravity-cli/settings.json'

echo "Sync complete -> $REMOTE"
