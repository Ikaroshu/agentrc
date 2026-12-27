#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
TEST_DIR="$(mktemp -d)"
BIN_DIR="$TEST_DIR/bin"
REMOTE_BASELINE="$TEST_DIR/remote-baseline.toml"
REMOTE_EXPECTED="$TEST_DIR/remote-expected.toml"
CLAUDE_BASELINE="$TEST_DIR/claude-baseline.json"
CLAUDE_EXPECTED="$TEST_DIR/claude-expected.json"
AGY_BASELINE="$TEST_DIR/agy-baseline.json"
AGY_EXPECTED="$TEST_DIR/agy-expected.json"
PI_BASELINE="$TEST_DIR/pi-baseline.json"
PI_EXPECTED="$TEST_DIR/pi-expected.json"

cleanup() {
  rm -rf "$TEST_DIR"
}
trap cleanup EXIT

mkdir -p "$BIN_DIR"

cat >"$REMOTE_BASELINE" <<'EOF'
model = "remote-model"
remote_marker = true

[desktop]
mac-menu-bar-enabled = true
ambient-suggestions-enabled = false

[projects."/remote/project"]
trust_level = "trusted"
EOF
python3 "$ROOT_DIR/scripts/merge-codex-config.py" \
  "$REMOTE_BASELINE" "$ROOT_DIR/codex/config.toml" >"$REMOTE_EXPECTED"

cat >"$CLAUDE_BASELINE" <<'EOF'
{
  "model": "remote-model",
  "env": {"REMOTE_TOKEN": "secret"},
  "permissions": {"defaultMode": "bypassPermissions"},
  "statusLine": {"type": "command", "command": "legacy", "padding": 1}
}
EOF
python3 "$ROOT_DIR/scripts/merge-claude-settings.py" \
  "$CLAUDE_BASELINE" "$ROOT_DIR/claude/settings.json" >"$CLAUDE_EXPECTED"

cat >"$AGY_BASELINE" <<'EOF'
{
  "model": "remote-model",
  "altScreenMode": "always",
  "trustedWorkspaces": ["/remote/project"],
  "permissions": {"allow": ["command(git status)"], "deny": ["command(sudo)"]},
  "statusLine": {"type": "command", "command": "legacy", "padding": 1}
}
EOF
python3 "$ROOT_DIR/scripts/merge-agy-settings.py" \
  "$AGY_BASELINE" "$ROOT_DIR/agy/settings.json" >"$AGY_EXPECTED"

cat >"$PI_BASELINE" <<'EOF'
{
  "defaultModel": "remote-model",
  "lastChangelogVersion": "1.5.2",
  "packages": ["npm:pi-memory@0.4.1", "npm:remote-only@1.0.0"]
}
EOF
python3 "$ROOT_DIR/scripts/merge-pi-settings.py" \
  "$PI_BASELINE" "$ROOT_DIR/pi/settings.json" >"$PI_EXPECTED"

cat >"$BIN_DIR/ssh" <<'EOF'
#!/usr/bin/env bash

set -euo pipefail

remote="${1:?missing remote}"
command="${2:?missing command}"
if [ "$remote" != "test" ]; then
  echo "Unexpected remote: $remote" >&2
  exit 1
fi

remote_path() {
  local relative_path="${1#\~/}"
  if [ "$relative_path" = "$1" ]; then
    echo "Unexpected remote path: $1" >&2
    exit 1
  fi
  printf '%s\n' "$SYNC_REMOTE_HOME/$relative_path"
}

case "$command" in
  'for target in '*'; do if [ -L "$target" ]; then rm "$target"; fi; done && mkdir -p '*)
    targets="${command#for target in }"
    targets="${targets%%; do *}"
    for target in $targets; do
      target_path="$(remote_path "$target")"
      if [ -L "$target_path" ]; then
        rm "$target_path"
      fi
    done
    for directory in ${command##*&& mkdir -p }; do
      mkdir -p "$(remote_path "$directory")"
    done
    ;;
  'cat ~/.codex/config.toml 2>/dev/null || true')
    if [ -f "$SYNC_REMOTE_HOME/.codex/config.toml" ]; then
      cat "$SYNC_REMOTE_HOME/.codex/config.toml"
    fi
    ;;
  'cat > ~/.codex/config.toml')
    mkdir -p "$SYNC_REMOTE_HOME/.codex"
    cat >"$SYNC_REMOTE_HOME/.codex/config.toml"
    ;;
  'cat ~/.claude/settings.json 2>/dev/null || true')
    if [ -f "$SYNC_REMOTE_HOME/.claude/settings.json" ]; then
      cat "$SYNC_REMOTE_HOME/.claude/settings.json"
    fi
    ;;
  'cat > ~/.claude/settings.json')
    mkdir -p "$SYNC_REMOTE_HOME/.claude"
    cat >"$SYNC_REMOTE_HOME/.claude/settings.json"
    ;;
  'cat ~/.gemini/antigravity-cli/settings.json 2>/dev/null || true')
    if [ -f "$SYNC_REMOTE_HOME/.gemini/antigravity-cli/settings.json" ]; then
      cat "$SYNC_REMOTE_HOME/.gemini/antigravity-cli/settings.json"
    fi
    ;;
  'cat > ~/.gemini/antigravity-cli/settings.json')
    mkdir -p "$SYNC_REMOTE_HOME/.gemini/antigravity-cli"
    cat >"$SYNC_REMOTE_HOME/.gemini/antigravity-cli/settings.json"
    ;;
  'cat ~/.pi/agent/settings.json 2>/dev/null || true')
    if [ -f "$SYNC_REMOTE_HOME/.pi/agent/settings.json" ]; then
      cat "$SYNC_REMOTE_HOME/.pi/agent/settings.json"
    fi
    ;;
  'cat > ~/.pi/agent/settings.json')
    mkdir -p "$SYNC_REMOTE_HOME/.pi/agent"
    cat >"$SYNC_REMOTE_HOME/.pi/agent/settings.json"
    ;;
  *)
    echo "Unexpected remote command: $command" >&2
    exit 1
    ;;
esac
EOF

cat >"$BIN_DIR/scp" <<'EOF'
#!/usr/bin/env bash

set -euo pipefail

source_path="$2"
destination="$3"
relative_destination="${destination#test:~/}"
if [ "$relative_destination" = "$destination" ]; then
  echo "Unexpected copy destination: $destination" >&2
  exit 1
fi
if [ "$1" = "-rq" ]; then
  destination_directory="$SYNC_REMOTE_HOME/$relative_destination"
else
  destination_directory="$SYNC_REMOTE_HOME/$(dirname "$relative_destination")"
fi
if [ ! -d "$destination_directory" ]; then
  echo "Missing remote destination directory: $destination_directory" >&2
  exit 1
fi
cp -R "$source_path" "$SYNC_REMOTE_HOME/$relative_destination"
EOF

chmod +x "$BIN_DIR/ssh" "$BIN_DIR/scp"

prepare_remote_home() {
  local remote_home="$1"

  mkdir -p "$remote_home/.codex/agents" "$remote_home/.codex/rules" \
    "$remote_home/.agents/skills/unrelated" "$remote_home/.claude/skills/unrelated" \
    "$remote_home/.gemini/config/agents" "$remote_home/.gemini/config/skills/unrelated" \
    "$remote_home/.gemini/antigravity-cli" \
    "$remote_home/.pi/agent/skills/unrelated" "$remote_home/.pi/agent/memory"
  cp "$REMOTE_BASELINE" "$remote_home/.codex/config.toml"
  cp "$CLAUDE_BASELINE" "$remote_home/.claude/settings.json"
  cp "$AGY_BASELINE" "$remote_home/.gemini/antigravity-cli/settings.json"
  cp "$PI_BASELINE" "$remote_home/.pi/agent/settings.json"
  printf 'legacy instructions\n' >"$remote_home/.claude/CLAUDE.md"
  printf 'legacy agy instructions\n' >"$remote_home/.gemini/config/AGENTS.md"
  printf '{"plugins": {"swarm": {"enabled": true}}}\n' >"$remote_home/.gemini/config/config.json"
  printf 'unrelated role\n' >"$remote_home/.codex/agents/unrelated.toml"
  printf 'unrelated rule\n' >"$remote_home/.codex/rules/unrelated.rules"
  printf 'unrelated skill\n' >"$remote_home/.agents/skills/unrelated/SKILL.md"
  printf 'unrelated claude skill\n' >"$remote_home/.claude/skills/unrelated/SKILL.md"
  printf 'unrelated agy agent\n' >"$remote_home/.gemini/config/agents/unrelated.md"
  printf 'unrelated agy skill\n' >"$remote_home/.gemini/config/skills/unrelated/SKILL.md"
  cp "$remote_home/.codex/agents/unrelated.toml" "$remote_home/role-before"
  cp "$remote_home/.codex/rules/unrelated.rules" "$remote_home/rule-before"
  cp "$remote_home/.agents/skills/unrelated/SKILL.md" "$remote_home/skill-before"
  cp "$remote_home/.claude/skills/unrelated/SKILL.md" "$remote_home/claude-skill-before"
  cp "$remote_home/.gemini/config/config.json" "$remote_home/agy-config-before"
  cp "$remote_home/.gemini/config/agents/unrelated.md" "$remote_home/agy-agent-before"
  cp "$remote_home/.gemini/config/skills/unrelated/SKILL.md" "$remote_home/agy-skill-before"
  printf 'unrelated pi skill\n' >"$remote_home/.pi/agent/skills/unrelated/SKILL.md"
  printf 'remote memory\n' >"$remote_home/.pi/agent/memory/MEMORY.md"
  printf '{"openai": {}}\n' >"$remote_home/.pi/agent/auth.json"
  cp "$remote_home/.pi/agent/skills/unrelated/SKILL.md" "$remote_home/pi-skill-before"
  cp "$remote_home/.pi/agent/memory/MEMORY.md" "$remote_home/pi-memory-before"
  cp "$remote_home/.pi/agent/auth.json" "$remote_home/pi-auth-before"

  # Links a local ./install.sh leaves behind, pointing into that machine's checkout.
  mkdir -p "$remote_home/checkout/skill" "$remote_home/.codex" "$remote_home/.pi/agent/extensions"
  printf 'checkout file\n' >"$remote_home/checkout/file"
  printf 'checkout skill\n' >"$remote_home/checkout/skill/SKILL.md"
  cp -R "$remote_home/checkout" "$remote_home/checkout-before"
  ln -s "$remote_home/checkout/file" "$remote_home/.codex/AGENTS.md"
  ln -s "$remote_home/checkout/file" "$remote_home/.codex/label-model.sh"
  ln -s "$remote_home/checkout/skill" "$remote_home/.agents/skills/herdr"
  ln -s "$remote_home/checkout/file" "$remote_home/.claude/statusline.sh"
  ln -s "$remote_home/checkout/skill" "$remote_home/.claude/skills/herdr"
  ln -s "$remote_home/checkout/file" "$remote_home/.gemini/antigravity-cli/statusline.sh"
  ln -s "$remote_home/checkout/skill" "$remote_home/.gemini/config/skills/herdr"
  ln -s "$remote_home/checkout/file" "$remote_home/.pi/agent/extensions/memory.ts"
  ln -s "$remote_home/checkout/skill" "$remote_home/.pi/agent/skills/herdr"
}

check_regular_copy() {
  local name="$1"
  local source="$2"
  local target="$3"

  if [ ! -f "$target" ] || [ -L "$target" ] || ! cmp -s "$source" "$target"; then
    echo "$name sync did not deploy an exact regular copy: ${target#"$TEST_DIR"/}" >&2
    exit 1
  fi
}

check_skill_copies() {
  local name="$1"
  local source_dir="$2"
  local target_dir="$3"
  local source

  while IFS= read -r source; do
    check_regular_copy "$name" "$source" "$target_dir/${source#"$source_dir"/}"
  done < <(find "$source_dir" -type f)
}

check_codex_sync() {
  local name="$1"
  local remote_home="$2"

  if ! cmp -s "$REMOTE_EXPECTED" "$remote_home/.codex/config.toml"; then
    diff -u "$REMOTE_EXPECTED" "$remote_home/.codex/config.toml" >&2
    echo "$name sync did not preserve and merge remote config" >&2
    exit 1
  fi
  check_regular_copy "$name" "$ROOT_DIR/codex/AGENTS.md" "$remote_home/.codex/AGENTS.md"
  check_regular_copy "$name" "$ROOT_DIR/codex/label-model.sh" "$remote_home/.codex/label-model.sh"
  for source in "$ROOT_DIR"/codex/agents/*.toml; do
    check_regular_copy "$name" "$source" "$remote_home/.codex/agents/${source##*/}"
  done
  check_skill_copies "$name" "$ROOT_DIR/codex/skills" "$remote_home/.agents/skills"
}

check_claude_sync() {
  local name="$1"
  local remote_home="$2"

  if ! cmp -s "$CLAUDE_EXPECTED" "$remote_home/.claude/settings.json"; then
    diff -u "$CLAUDE_EXPECTED" "$remote_home/.claude/settings.json" >&2
    echo "$name sync did not preserve and merge remote Claude settings" >&2
    exit 1
  fi
  check_regular_copy "$name" "$ROOT_DIR/claude/AGENTS.md" "$remote_home/.claude/CLAUDE.md"
  check_regular_copy "$name" "$ROOT_DIR/claude/statusline.sh" "$remote_home/.claude/statusline.sh"
  check_regular_copy "$name" "$ROOT_DIR/claude/herdr-resume.py" "$remote_home/.claude/herdr-resume.py"
  for source in "$ROOT_DIR"/claude/agents/*.md; do
    check_regular_copy "$name" "$source" "$remote_home/.claude/agents/${source##*/}"
  done
  check_skill_copies "$name" "$ROOT_DIR/claude/skills" "$remote_home/.claude/skills"
}

check_agy_sync() {
  local name="$1"
  local remote_home="$2"

  if ! cmp -s "$AGY_EXPECTED" "$remote_home/.gemini/antigravity-cli/settings.json"; then
    diff -u "$AGY_EXPECTED" "$remote_home/.gemini/antigravity-cli/settings.json" >&2
    echo "$name sync did not preserve and merge remote Antigravity settings" >&2
    exit 1
  fi
  check_regular_copy "$name" "$ROOT_DIR/agy/AGENTS.md" "$remote_home/.gemini/config/AGENTS.md"
  check_regular_copy "$name" "$ROOT_DIR/agy/statusline.sh" "$remote_home/.gemini/antigravity-cli/statusline.sh"
  check_regular_copy "$name" "$ROOT_DIR/agy/herdr-resume.py" "$remote_home/.gemini/antigravity-cli/herdr-resume.py"
  for source in "$ROOT_DIR"/agy/agents/*.md; do
    check_regular_copy "$name" "$source" "$remote_home/.gemini/config/agents/${source##*/}"
  done
  check_skill_copies "$name" "$ROOT_DIR/agy/skills" "$remote_home/.gemini/config/skills"
}

check_pi_sync() {
  local name="$1"
  local remote_home="$2"

  if ! cmp -s "$PI_EXPECTED" "$remote_home/.pi/agent/settings.json"; then
    diff -u "$PI_EXPECTED" "$remote_home/.pi/agent/settings.json" >&2
    echo "$name sync did not preserve and merge remote pi settings" >&2
    exit 1
  fi
  check_regular_copy "$name" "$ROOT_DIR/pi/AGENTS.md" "$remote_home/.pi/agent/AGENTS.md"
  check_regular_copy "$name" "$ROOT_DIR/pi/web-search.json" "$remote_home/.pi/agent/web-search.json"
  for source in "$ROOT_DIR"/pi/extensions/*.ts; do
    check_regular_copy "$name" "$source" "$remote_home/.pi/agent/extensions/${source##*/}"
  done
  check_skill_copies "$name" "$ROOT_DIR/pi/skills" "$remote_home/.pi/agent/skills"
}

check_preserved() {
  local name="$1"
  local remote_home="$2"
  local pair

  for pair in \
    ".codex/agents/unrelated.toml:role-before" \
    ".codex/rules/unrelated.rules:rule-before" \
    ".agents/skills/unrelated/SKILL.md:skill-before" \
    ".claude/skills/unrelated/SKILL.md:claude-skill-before" \
    ".gemini/config/config.json:agy-config-before" \
    ".gemini/config/agents/unrelated.md:agy-agent-before" \
    ".gemini/config/skills/unrelated/SKILL.md:agy-skill-before" \
    ".pi/agent/skills/unrelated/SKILL.md:pi-skill-before" \
    ".pi/agent/memory/MEMORY.md:pi-memory-before" \
    ".pi/agent/auth.json:pi-auth-before"; do
    if ! cmp -s "$remote_home/${pair%%:*}" "$remote_home/${pair#*:}"; then
      echo "$name sync changed unrelated remote state: ${pair%%:*}" >&2
      exit 1
    fi
  done
  if ! diff -r "$remote_home/checkout" "$remote_home/checkout-before" >/dev/null; then
    echo "$name sync wrote through a link into the remote checkout" >&2
    exit 1
  fi
}

run_sync_test() {
  local name="$1"
  local script="$2"
  local remote_home="$TEST_DIR/$name-remote-home"

  prepare_remote_home "$remote_home"
  PATH="$BIN_DIR:$PATH" SYNC_REMOTE_HOME="$remote_home" "$script" test >/dev/null
  PATH="$BIN_DIR:$PATH" SYNC_REMOTE_HOME="$remote_home" "$script" test >/dev/null

  case "$name" in
    root)
      check_codex_sync "$name" "$remote_home"
      check_claude_sync "$name" "$remote_home"
      check_agy_sync "$name" "$remote_home"
      check_pi_sync "$name" "$remote_home"
      ;;
    codex)
      check_codex_sync "$name" "$remote_home"
      if ! cmp -s "$CLAUDE_BASELINE" "$remote_home/.claude/settings.json" ||
         ! cmp -s "$AGY_BASELINE" "$remote_home/.gemini/antigravity-cli/settings.json"; then
        echo "codex sync changed Claude or Antigravity settings" >&2
        exit 1
      fi
      ;;
    claude)
      check_claude_sync "$name" "$remote_home"
      if ! cmp -s "$REMOTE_BASELINE" "$remote_home/.codex/config.toml" ||
         ! cmp -s "$AGY_BASELINE" "$remote_home/.gemini/antigravity-cli/settings.json"; then
        echo "claude sync changed Codex or Antigravity settings" >&2
        exit 1
      fi
      ;;
    agy)
      check_agy_sync "$name" "$remote_home"
      if ! cmp -s "$CLAUDE_BASELINE" "$remote_home/.claude/settings.json" ||
         ! cmp -s "$REMOTE_BASELINE" "$remote_home/.codex/config.toml"; then
        echo "agy sync changed Codex or Claude settings" >&2
        exit 1
      fi
      ;;
    pi)
      check_pi_sync "$name" "$remote_home"
      if ! cmp -s "$CLAUDE_BASELINE" "$remote_home/.claude/settings.json" ||
         ! cmp -s "$AGY_BASELINE" "$remote_home/.gemini/antigravity-cli/settings.json" ||
         ! cmp -s "$REMOTE_BASELINE" "$remote_home/.codex/config.toml"; then
        echo "pi sync changed Codex, Claude, or Antigravity settings" >&2
        exit 1
      fi
      ;;
  esac
  check_preserved "$name" "$remote_home"
}

run_sync_test root "$ROOT_DIR/sync-remote.sh"
run_sync_test codex "$ROOT_DIR/codex/sync-remote.sh"
run_sync_test claude "$ROOT_DIR/claude/sync-remote.sh"
run_sync_test agy "$ROOT_DIR/agy/sync-remote.sh"
run_sync_test pi "$ROOT_DIR/pi/sync-remote.sh"

echo "Remote sync test passed (active sources deployed and unrelated state preserved across repeated sync)."
