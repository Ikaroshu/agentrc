#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TEST_HOME="$(mktemp -d)"

cleanup() {
  rm -rf "$TEST_HOME"
}
trap cleanup EXIT

mkdir -p "$TEST_HOME/.gemini/config/agents" "$TEST_HOME/.gemini/config/skills/unrelated" \
  "$TEST_HOME/.gemini/config/skills/merge" "$TEST_HOME/.gemini/antigravity-cli" "$TEST_HOME/.codex"

cat >"$TEST_HOME/.gemini/antigravity-cli/settings.json" <<'EOF'
{
  "model": "machine-model",
  "altScreenMode": "always",
  "trustedWorkspaces": ["/Users/shu/Projects/agentrc"],
  "permissions": {"allow": ["command(git status)"], "deny": ["command(sudo)"]},
  "statusLine": {"type": "command", "command": "legacy", "padding": 1}
}
EOF
printf '{"plugins": {"swarm": {"enabled": true}}}\n' >"$TEST_HOME/.gemini/config/config.json"
printf 'legacy instructions\n' >"$TEST_HOME/.gemini/config/AGENTS.md"
printf 'legacy merge\n' >"$TEST_HOME/.gemini/config/skills/merge/SKILL.md"
printf 'unrelated agent\n' >"$TEST_HOME/.gemini/config/agents/unrelated.md"
printf 'unrelated skill\n' >"$TEST_HOME/.gemini/config/skills/unrelated/SKILL.md"
printf 'codex state\n' >"$TEST_HOME/.codex/config.toml"

cp "$TEST_HOME/.gemini/antigravity-cli/settings.json" "$TEST_HOME/settings-before.json"
cp "$TEST_HOME/.gemini/config/config.json" "$TEST_HOME/config-before.json"
cp "$TEST_HOME/.gemini/config/agents/unrelated.md" "$TEST_HOME/agent-before"
cp "$TEST_HOME/.gemini/config/skills/unrelated/SKILL.md" "$TEST_HOME/skill-before"
cp "$TEST_HOME/.codex/config.toml" "$TEST_HOME/codex-before"
python3 "$ROOT_DIR/scripts/merge-agy-settings.py" --home "$TEST_HOME" \
  "$TEST_HOME/settings-before.json" "$ROOT_DIR/agy/settings.json" >"$TEST_HOME/settings-expected.json"

HOME="$TEST_HOME" "$ROOT_DIR/agy/install.sh" >/dev/null
HOME="$TEST_HOME" "$ROOT_DIR/agy/install.sh" >/dev/null

if [ -L "$TEST_HOME/.gemini/antigravity-cli/settings.json" ] ||
   ! cmp -s "$TEST_HOME/settings-expected.json" "$TEST_HOME/.gemini/antigravity-cli/settings.json"; then
  echo "Installed Antigravity settings do not match the expected baseline merge" >&2
  exit 1
fi

expect_link() {
  local target="$1"
  local source="$2"

  if [ ! -L "$target" ] || [ "$(readlink "$target")" != "$source" ]; then
    echo "Expected ${target#"$TEST_HOME"/} to link to $source" >&2
    exit 1
  fi
}

expect_link "$TEST_HOME/.gemini/config/AGENTS.md" "$ROOT_DIR/agy/AGENTS.md"
expect_link "$TEST_HOME/.gemini/antigravity-cli/statusline.sh" "$ROOT_DIR/agy/statusline.sh"
expect_link "$TEST_HOME/.gemini/antigravity-cli/herdr-resume.py" "$ROOT_DIR/agy/herdr-resume.py"
for source in "$ROOT_DIR"/agy/agents/*.md; do
  expect_link "$TEST_HOME/.gemini/config/agents/${source##*/}" "$source"
done
for source in "$ROOT_DIR"/agy/skills/*/SKILL.md; do
  skill_dir="${source%/SKILL.md}"
  expect_link "$TEST_HOME/.gemini/config/skills/${skill_dir##*/}" "$skill_dir"
done

if ! cmp -s "$TEST_HOME/.gemini/config/AGENTS.md.bak" <(printf 'legacy instructions\n') ||
   ! cmp -s "$TEST_HOME/.gemini/config/skills/merge.bak/SKILL.md" <(printf 'legacy merge\n'); then
  echo "Expected replaced legacy Antigravity files to be backed up" >&2
  exit 1
fi

preserved_paths=(
  ".gemini/config/config.json:config-before.json"
  ".gemini/config/agents/unrelated.md:agent-before"
  ".gemini/config/skills/unrelated/SKILL.md:skill-before"
  ".codex/config.toml:codex-before"
)
for pair in "${preserved_paths[@]}"; do
  if ! cmp -s "$TEST_HOME/${pair%%:*}" "$TEST_HOME/${pair#*:}"; then
    echo "Antigravity install changed unrelated machine state: ${pair%%:*}" >&2
    exit 1
  fi
done

echo "Antigravity installer test passed (machine settings and unrelated state preserved)."
