#!/usr/bin/env bash
# Install Antigravity CLI settings, custom subagents, instructions, and skills from this repository.
# Machine-local settings are merged; managed instructions, subagents, scripts, and skills are symlinked.

set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$REPO_DIR/.." && pwd)"
AGY_CONFIG_DIR="$HOME/.gemini/config"
AGY_CLI_DIR="$HOME/.gemini/antigravity-cli"

link_path() {
  local src="$1"
  local dst="$2"
  local rel="$3"

  if [ -L "$dst" ] && [ "$(readlink "$dst")" = "$src" ]; then
    echo "  OK $rel"
    return
  fi

  mkdir -p "$(dirname "$dst")"

  if [ -e "$dst" ] && [ ! -L "$dst" ]; then
    mv "$dst" "$dst.bak"
    echo "BACK $rel -> $dst.bak"
  elif [ -L "$dst" ]; then
    rm "$dst"
  fi

  ln -s "$src" "$dst"
  echo "LINK $rel"
}

install_settings() {
  local dst="$AGY_CLI_DIR/settings.json"
  local current
  local merged

  mkdir -p "$AGY_CLI_DIR"
  current="$(mktemp)"
  merged="$(mktemp)"

  if [ -e "$dst" ]; then
    cp "$dst" "$current"
  fi

  python3 "$ROOT_DIR/scripts/merge-agy-settings.py" --home "$HOME" "$current" "$REPO_DIR/settings.json" >"$merged"
  rm "$current"

  if [ -f "$dst" ] && [ ! -L "$dst" ] && cmp -s "$merged" "$dst"; then
    rm "$merged"
    echo "  OK settings.json"
    return
  fi

  if [ -L "$dst" ]; then
    rm "$dst"
  fi

  mv "$merged" "$dst"
  echo "MERGE settings.json"
}

echo "Installing Antigravity settings from $REPO_DIR -> $AGY_CONFIG_DIR and $AGY_CLI_DIR"
echo

link_path "$REPO_DIR/AGENTS.md" "$AGY_CONFIG_DIR/AGENTS.md" "config/AGENTS.md"
for agent_file in "$REPO_DIR"/agents/*.md; do
  agent="${agent_file##*/}"
  link_path "$agent_file" "$AGY_CONFIG_DIR/agents/$agent" "config/agents/$agent"
done
link_path "$REPO_DIR/statusline.sh" "$AGY_CLI_DIR/statusline.sh" "antigravity-cli/statusline.sh"
link_path "$REPO_DIR/herdr-resume.py" "$AGY_CLI_DIR/herdr-resume.py" "antigravity-cli/herdr-resume.py"
install_settings

echo
echo "Installing Antigravity skills from $REPO_DIR/skills -> $AGY_CONFIG_DIR/skills"
echo

for skill_dir in "$REPO_DIR"/skills/*; do
  if [ -f "$skill_dir/SKILL.md" ]; then
    skill="${skill_dir##*/}"
    link_path "$skill_dir" "$AGY_CONFIG_DIR/skills/$skill" "$skill"
  fi
done

echo
echo "Done. Antigravity settings are installed from this repository."
