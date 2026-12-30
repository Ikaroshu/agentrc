#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PYTHONPYCACHEPREFIX="${PYTHONPYCACHEPREFIX:-${TMPDIR:-/tmp}/agentrc_pycache}"
export PYTHONPYCACHEPREFIX

require_regular_file() {
  local path="$1"

  if [ ! -f "$ROOT_DIR/$path" ] || [ -L "$ROOT_DIR/$path" ]; then
    echo "Expected regular file: $path" >&2
    return 1
  fi
}

require_executable() {
  local path="$1"

  if [ ! -x "$ROOT_DIR/$path" ]; then
    echo "Expected executable: $path" >&2
    return 1
  fi
}

python_with_module() {
  local module="$1"
  local configured="$2"
  local candidate

  for candidate in "$configured" python3.12 python3.11 python3; do
    if [ -n "$candidate" ] &&
       command -v "$candidate" >/dev/null 2>&1 &&
       "$candidate" -c "import $module" >/dev/null 2>&1; then
      echo "$candidate"
      return
    fi
  done

  echo "No Python with $module found." >&2
  return 1
}

PYTHON_TOML_BIN="$(python_with_module tomllib "${PYTHON_TOML:-}")"
PYTHON_YAML_BIN="$(python_with_module yaml "${PYTHON_YAML:-}")"

required_files=(
  AGENTS.md
  codex/AGENTS.md
  codex/config.toml
  codex/label-model.sh
  claude/AGENTS.md
  claude/settings.json
  claude/statusline.sh
  claude/herdr-resume.py
  agy/AGENTS.md
  agy/settings.json
  agy/statusline.sh
  agy/herdr-resume.py
  pi/AGENTS.md
  pi/models.json
  pi/settings.json
  pi/web-search.json
  pi/keybindings.json
  pi/extensions/guard.ts
  pi/extensions/guard-fastpath.ts
  pi/extensions/local-llm.ts
  pi/extensions/local-llm-state.ts
  pi/extensions/footer.ts
  pi/extensions/memory.ts
  pi/extensions/title.ts
  pi/extensions/exit.ts
  scripts/merge-codex-config.py
  scripts/test-merge-codex-config.py
  scripts/merge-claude-settings.py
  scripts/test-merge-claude-settings.py
  scripts/merge-agy-settings.py
  scripts/test-merge-agy-settings.py
  scripts/merge-pi-settings.py
  scripts/test-merge-pi-settings.py
  scripts/test-research-serve.py
  herdr-app/settings.json
  herdr-app/layouts/main-titled.json
  herdr-app/mods/panel-switch/main.js
  herdr-app/mods/files-plus/main.js
  herdr-app/mods/file-view/main.js
  herdr-app/mods/spaces-card/main.js
  herdr-app/mods/new-menu-plus/main.js
  herdr-app/mods/git-graph/main.js
  herdr-app/mods/issues/main.js
)
for path in "${required_files[@]}"; do
  require_regular_file "$path"
done

for role_file in "$ROOT_DIR"/codex/agents/*.toml; do
  require_regular_file "codex/agents/${role_file##*/}"
done

skills=()
for skill_dir in "$ROOT_DIR"/codex/skills/*; do
  skill="${skill_dir##*/}"
  require_regular_file "codex/skills/$skill/SKILL.md"
  skills+=("$skill")
done

for agent_file in "$ROOT_DIR"/claude/agents/*.md; do
  require_regular_file "claude/agents/${agent_file##*/}"
done

claude_skills=()
for skill_dir in "$ROOT_DIR"/claude/skills/*; do
  skill="${skill_dir##*/}"
  require_regular_file "claude/skills/$skill/SKILL.md"
  claude_skills+=("$skill")
done

for agent_file in "$ROOT_DIR"/agy/agents/*.md; do
  require_regular_file "agy/agents/${agent_file##*/}"
done

agy_skills=()
for skill_dir in "$ROOT_DIR"/agy/skills/*; do
  skill="${skill_dir##*/}"
  require_regular_file "agy/skills/$skill/SKILL.md"
  agy_skills+=("$skill")
done

pi_skills=()
for skill_dir in "$ROOT_DIR"/pi/skills/*; do
  skill="${skill_dir##*/}"
  require_regular_file "pi/skills/$skill/SKILL.md"
  pi_skills+=("$skill")
done

active_symlinks="$(find "$ROOT_DIR/codex" "$ROOT_DIR/claude" "$ROOT_DIR/agy" "$ROOT_DIR/pi" -type l -print)"
if [ -n "$active_symlinks" ]; then
  echo "Active Codex, Claude, Antigravity, and pi sources must be regular files:" >&2
  echo "$active_symlinks" >&2
  exit 1
fi

executables=(
  install.sh
  sync-remote.sh
  codex/install.sh
  codex/sync-remote.sh
  codex/label-model.sh
  claude/install.sh
  claude/sync-remote.sh
  claude/statusline.sh
  agy/install.sh
  agy/sync-remote.sh
  agy/statusline.sh
  pi/install.sh
  scripts/validate-config.sh
  scripts/test-codex-install.sh
  scripts/test-claude-install.sh
  scripts/test-agy-install.sh
  scripts/test-pi-install.sh
  scripts/test-sync-remote.sh
  scripts/merge-codex-config.py
  scripts/test-merge-codex-config.py
  scripts/merge-claude-settings.py
  scripts/test-merge-claude-settings.py
  scripts/merge-agy-settings.py
  scripts/test-merge-agy-settings.py
  scripts/merge-pi-settings.py
  scripts/test-merge-pi-settings.py
  scripts/test-research-serve.py
  scripts/test-guard-fastpath.mjs
  scripts/test-local-llm.mjs
  herdr-app/install.sh
)
for path in "${executables[@]}"; do
  require_executable "$path"
done

shell_scripts=(
  install.sh
  sync-remote.sh
  codex/install.sh
  codex/sync-remote.sh
  codex/label-model.sh
  claude/install.sh
  claude/sync-remote.sh
  claude/statusline.sh
  agy/install.sh
  agy/sync-remote.sh
  agy/statusline.sh
  pi/install.sh
  scripts/validate-config.sh
  scripts/test-codex-install.sh
  scripts/test-claude-install.sh
  scripts/test-agy-install.sh
  scripts/test-pi-install.sh
  scripts/test-sync-remote.sh
  herdr-app/install.sh
)
for path in "${shell_scripts[@]}"; do
  bash -n "$ROOT_DIR/$path"
done

find "$ROOT_DIR/herdr-app" -name '*.json' -exec python3 -m json.tool {} \; >/dev/null

runtime_paths=(
  "$ROOT_DIR/install.sh"
  "$ROOT_DIR/sync-remote.sh"
  "$ROOT_DIR/codex"
  "$ROOT_DIR/claude"
  "$ROOT_DIR/agy"
  "$ROOT_DIR/pi"
  "$ROOT_DIR/scripts/merge-codex-config.py"
  "$ROOT_DIR/scripts/test-merge-codex-config.py"
  "$ROOT_DIR/scripts/merge-claude-settings.py"
  "$ROOT_DIR/scripts/test-merge-claude-settings.py"
  "$ROOT_DIR/scripts/merge-agy-settings.py"
  "$ROOT_DIR/scripts/test-merge-agy-settings.py"
  "$ROOT_DIR/scripts/merge-pi-settings.py"
  "$ROOT_DIR/scripts/test-merge-pi-settings.py"
  "$ROOT_DIR/scripts/test-research-serve.py"
  "$ROOT_DIR/scripts/test-codex-install.sh"
  "$ROOT_DIR/scripts/test-claude-install.sh"
  "$ROOT_DIR/scripts/test-agy-install.sh"
  "$ROOT_DIR/scripts/test-pi-install.sh"
  "$ROOT_DIR/scripts/test-sync-remote.sh"
  "$ROOT_DIR/pi/extensions/guard-fastpath.ts"
  "$ROOT_DIR/scripts/test-guard-fastpath.mjs"
  "$ROOT_DIR/scripts/test-local-llm.mjs"
)
if rg -n 'archive/' "${runtime_paths[@]}" | rg -v '\.plans/archive/'; then
  echo "Active Codex, Claude, or pi code references the inert archive" >&2
  exit 1
fi

"$PYTHON_TOML_BIN" - "$ROOT_DIR" <<'PY'
from pathlib import Path
import sys
import tomllib

root = Path(sys.argv[1])

with (root / "codex/config.toml").open("rb") as config_file:
    config = tomllib.load(config_file)
if set(config) != {
    "model",
    "model_reasoning_effort",
    "personality",
    "desktop",
    "features",
    "hooks",
}:
    raise SystemExit("codex/config.toml must contain only portable behavior and UI settings")
if config["features"] != {"daemon_auto_start": False}:
    raise SystemExit("codex/config.toml features must only disable the background app server")
label_hook = {"type": "command", "command": "bash ~/.codex/label-model.sh", "async": True, "timeout": 10}
if config["hooks"] != {"UserPromptSubmit": [{"hooks": [label_hook]}]}:
    raise SystemExit("codex/config.toml hooks must only label the Herdr terminal with the model, in the background")

if config["model"] != "gpt-6.3-astra" or config["model_reasoning_effort"] != "high":
    raise SystemExit("expected Astra with high reasoning as the portable default")

# None inherits the session's model and effort, so a default-model change needs no role edit.
role_specs = {
    "explorer.toml": ("explorer", "gpt-6.2-sol", "high"),
    "implementer.toml": ("implementer", None, None),
    "reviewer.toml": ("reviewer", None, None),
}
role_files = {path.name for path in (root / "codex/agents").glob("*.toml")}
if role_files != set(role_specs):
    raise SystemExit(f"unexpected active roles: {sorted(role_files)}")

for filename, (expected_name, expected_model, expected_effort) in role_specs.items():
    with (root / "codex/agents" / filename).open("rb") as role_file:
        role = tomllib.load(role_file)
    expected_keys = {"name", "description", "developer_instructions"}
    if expected_model:
        expected_keys |= {"model", "model_reasoning_effort"}
    if set(role) != expected_keys:
        raise SystemExit(f"{filename}: unexpected top-level keys: {sorted(role)}")
    if role["name"] != expected_name:
        raise SystemExit(f"{filename}: expected role name {expected_name!r}")
    if role.get("model") != expected_model or role.get("model_reasoning_effort") != expected_effort:
        raise SystemExit(f"{filename}: expected {expected_model} with {expected_effort} reasoning")
    for field in ("description", "developer_instructions"):
        if not isinstance(role[field], str) or not role[field].strip():
            raise SystemExit(f"{filename}: {field} must be a non-empty string")

for name in ("implementer", "reviewer"):
    role = tomllib.loads((root / f"codex/agents/{name}.toml").read_text())
    _, frontmatter, body = (root / f"claude/agents/{name}.md").read_text().split("---\n", 2)
    if role["developer_instructions"].strip() != body.strip() or f"description: {role['description']}\n" not in frontmatter:
        raise SystemExit(f"{name}: Claude and Codex role descriptions and instructions must match")
    _, agy_frontmatter, agy_body = (root / f"agy/agents/{name}.md").read_text().split("---\n", 2)
    if role["developer_instructions"].strip() != agy_body.strip() or f"description: {role['description']}\n" not in agy_frontmatter:
        raise SystemExit(f"{name}: Antigravity and Codex role descriptions and instructions must match")


def sections(harness, own_section):
    parts = (root / harness / "AGENTS.md").read_text().split("\n## ")
    by_title = {part.split("\n", 1)[0]: part.strip() for part in parts}
    by_title.pop(own_section, None)
    return by_title


claude_sections = sections("claude", None)
if sections("codex", "Codex Runtime") != claude_sections:
    raise SystemExit("claude/AGENTS.md and codex/AGENTS.md must match except for Codex Runtime")
if sections("agy", "Antigravity Presentation") != claude_sections:
    raise SystemExit("agy/AGENTS.md and claude/AGENTS.md must match except for Antigravity Presentation")
del claude_sections["Development Workflow"]
if sections("pi", "Development Workflow") != claude_sections:
    raise SystemExit("pi/AGENTS.md must match the other harnesses except for Development Workflow")
PY

"$PYTHON_YAML_BIN" - "$ROOT_DIR" <<'PY'
from pathlib import Path
import json
import sys
import yaml

root = Path(sys.argv[1])

settings = json.loads((root / "claude/settings.json").read_text())
if settings != {
    "model": "opus",
    "effortLevel": "high",
    "attribution": {"commit": "", "pr": ""},
    "env": {
        "ANTHROPIC_MODEL": "opus",
        "CLAUDE_CODE_AUTO_CONNECT_IDE": "false",
        "CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL": "1",
    },
    "permissions": {"allow": ["Bash(gh issue close:*)", "Bash(gh issue comment:*)"]},
    "statusLine": {"type": "command", "command": "bash ~/.claude/statusline.sh"},
    "hooks": {
        "SessionStart": [
            {"hooks": [{"type": "command", "command": "python3 ~/.claude/herdr-resume.py", "timeout": 10}]}
        ]
    },
}:
    raise SystemExit("claude/settings.json must contain only the portable model, effort, disabled attribution, model-pin and IDE opt-out env, gh issue permissions, status line, and herdr resume hook")

pi_settings = json.loads((root / "pi/settings.json").read_text())
if pi_settings != {
    "defaultProvider": "local",
    "defaultModel": "localLLM",
    "defaultThinkingLevel": "high",
    "hideThinkingBlock": True,
    "enabledModels": [
        "local/localLLM",
        "anthropic/claude-sonnet-5-5",
        "openai/gpt-6-astra",
        "openai/gpt-6.1-sol",
        "openai/gpt-6.1-terra",
        "anthropic/claude-opus-5-5",
    ],
    "packages": ["npm:pi-web-search@1.7.0"],
    "skills": ["!~/.agents/skills/**"],
}:
    raise SystemExit("pi/settings.json must contain only the portable model defaults, thinking display, enabled models, pinned packages, and the Codex skill exclusion")
pi_models = json.loads((root / "pi/models.json").read_text())
local_provider = pi_models.get("providers", {}).get("local", {})
local_models = local_provider.get("models", [])
if (
    local_provider.get("baseUrl") != "http://127.0.0.1:8000/v1"
    or local_provider.get("api") != "openai-completions"
    or not any(model.get("id") == "localLLM" for model in local_models)
):
    raise SystemExit("pi/models.json must define the local/localLLM provider on http://127.0.0.1:8000/v1")
json.loads((root / "pi/web-search.json").read_text())

agent_specs = {
    "Explore.md": ("low", "Agent, Edit, Write, NotebookEdit"),
    "general-purpose.md": ("medium", "Agent"),
    "implementer.md": ("high", "Agent"),
    "reviewer.md": ("xhigh", "Agent, Edit, Write, NotebookEdit"),
}
agent_files = {path.name for path in (root / "claude/agents").glob("*.md")}
if agent_files != set(agent_specs):
    raise SystemExit(f"unexpected active Claude subagents: {sorted(agent_files)}")

for filename, (expected_effort, expected_disallowed) in agent_specs.items():
    text = (root / "claude/agents" / filename).read_text()
    _, frontmatter, body = text.split("---\n", 2)
    agent = yaml.safe_load(frontmatter)
    expected_keys = {"name", "description", "model", "effort"}
    if expected_disallowed:
        expected_keys.add("disallowedTools")
    if set(agent) != expected_keys:
        raise SystemExit(f"{filename}: unexpected frontmatter keys: {sorted(agent)}")
    if agent["name"] != filename.removesuffix(".md"):
        raise SystemExit(f"{filename}: name must match the filename")
    if agent["model"] != "opus" or agent["effort"] != expected_effort:
        raise SystemExit(f"{filename}: expected opus with {expected_effort} effort")
    if agent.get("disallowedTools") != expected_disallowed:
        raise SystemExit(f"{filename}: expected disallowedTools {expected_disallowed!r}")
    if not isinstance(agent["description"], str) or not agent["description"].strip() or not body.strip():
        raise SystemExit(f"{filename}: description and instructions must be non-empty")

agy_settings = json.loads((root / "agy/settings.json").read_text())
if agy_settings != {
    "model": "Gemini Neon (High)",
    "agentMode": "auto",
    "permissions": {
        "allow": [
            "read_file(~/.duckdb)",
            "read_file(~/.local/share/direnv)",
            "command(gh)",
            "command(git)",
            "command(open)",
            "command(hc)",
            "command(herdr-app)",
        ]
    },
    "statusLine": {"type": "command", "command": "bash ~/.gemini/antigravity-cli/statusline.sh"},
}:
    raise SystemExit("agy/settings.json must contain only the portable model, auto mode, sandbox/command permissions, and status line")

agy_agent_specs = {
    "implementer.md": ["read_file", "write_file", "edit_file", "run_command", "manage_task", "send_message"],
    "reviewer.md": ["read_file", "run_command", "manage_task", "send_message"],
}
agy_agent_files = {path.name for path in (root / "agy/agents").glob("*.md")}
if agy_agent_files != set(agy_agent_specs):
    raise SystemExit(f"unexpected active Antigravity subagents: {sorted(agy_agent_files)}")

for filename, expected_tools in agy_agent_specs.items():
    text = (root / "agy/agents" / filename).read_text()
    _, frontmatter, body = text.split("---\n", 2)
    agent = yaml.safe_load(frontmatter)
    expected_keys = {"name", "description", "mainAgent", "subagent", "model", "tools"}
    if set(agent) != expected_keys:
        raise SystemExit(f"agy/{filename}: unexpected frontmatter keys: {sorted(agent)}")
    if agent["name"] != filename.removesuffix(".md"):
        raise SystemExit(f"agy/{filename}: name must match the filename")
    if agent["mainAgent"] is not False or agent["subagent"] is not True or agent["model"] != "inherit":
        raise SystemExit(f"agy/{filename}: expected subagent-only role inheriting the session model")
    if agent["tools"] != expected_tools:
        raise SystemExit(f"agy/{filename}: expected tools {expected_tools!r}")
    if not isinstance(agent["description"], str) or not agent["description"].strip() or not body.strip():
        raise SystemExit(f"agy/{filename}: description and instructions must be non-empty")
PY

if ! diff -r "$ROOT_DIR/claude/skills" "$ROOT_DIR/codex/skills" ||
   ! diff -r "$ROOT_DIR/claude/skills" "$ROOT_DIR/agy/skills" ||
   ! diff -r "$ROOT_DIR/claude/skills/herdr" "$ROOT_DIR/pi/skills/herdr"; then
  echo "Skills shared between harnesses must be identical" >&2
  exit 1
fi

if rg -n -i 'gpt-|spawn_agent|followup_task|fork_turns|\bagent_type=' "$ROOT_DIR/claude" "$ROOT_DIR/agy"; then
  echo "Active Claude or Antigravity sources reference Codex-only runtime constructs" >&2
  exit 1
fi

skill_dirs=()
for skill in "${skills[@]}"; do skill_dirs+=("$ROOT_DIR/codex/skills/$skill"); done
for skill in "${claude_skills[@]}"; do skill_dirs+=("$ROOT_DIR/claude/skills/$skill"); done
for skill in "${agy_skills[@]}"; do skill_dirs+=("$ROOT_DIR/agy/skills/$skill"); done
for skill in "${pi_skills[@]}"; do skill_dirs+=("$ROOT_DIR/pi/skills/$skill"); done
"$PYTHON_YAML_BIN" - "${skill_dirs[@]}" <<'PY'
import re
import sys
from pathlib import Path

import yaml

for skill_dir in map(Path, sys.argv[1:]):
    label = f"{skill_dir.parent.parent.name}/skills/{skill_dir.name}"
    match = re.match(r"^---\n(.*?)\n---\n", (skill_dir / "SKILL.md").read_text(), re.DOTALL)
    if not match:
        raise SystemExit(f"{label}: SKILL.md must start with YAML frontmatter")
    skill = yaml.safe_load(match.group(1))
    if not isinstance(skill, dict) or set(skill) != {"name", "description"}:
        raise SystemExit(f"{label}: frontmatter must have exactly name and description")
    if skill["name"] != skill_dir.name or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", skill["name"]):
        raise SystemExit(f"{label}: name must be kebab-case and match the directory")
    description = skill["description"]
    if not isinstance(description, str) or not description.strip() or len(description) > 1024 or re.search("[<>]", description):
        raise SystemExit(f"{label}: description must be non-empty text of at most 1024 characters without angle brackets")
PY

python3 -m py_compile "$ROOT_DIR/scripts/merge-codex-config.py" "$ROOT_DIR/scripts/test-merge-codex-config.py" \
  "$ROOT_DIR/scripts/merge-claude-settings.py" "$ROOT_DIR/scripts/test-merge-claude-settings.py" \
  "$ROOT_DIR/scripts/merge-agy-settings.py" "$ROOT_DIR/scripts/test-merge-agy-settings.py" \
  "$ROOT_DIR/scripts/merge-pi-settings.py" "$ROOT_DIR/scripts/test-merge-pi-settings.py" \
  "$ROOT_DIR/codex/skills/research/serve.py" "$ROOT_DIR/scripts/test-research-serve.py" \
  "$ROOT_DIR/agy/herdr-resume.py" "$ROOT_DIR/claude/herdr-resume.py"
python3 "$ROOT_DIR/scripts/test-merge-codex-config.py"
python3 "$ROOT_DIR/scripts/test-merge-claude-settings.py"
python3 "$ROOT_DIR/scripts/test-merge-agy-settings.py"
python3 "$ROOT_DIR/scripts/test-merge-pi-settings.py"
python3 "$ROOT_DIR/scripts/test-research-serve.py"
if ! command -v node >/dev/null 2>&1; then
  echo "No node found; required for the guard fast path test." >&2
  exit 1
fi
node "$ROOT_DIR/scripts/test-guard-fastpath.mjs"
node "$ROOT_DIR/scripts/test-local-llm.mjs"
"$ROOT_DIR/scripts/test-codex-install.sh"
"$ROOT_DIR/scripts/test-claude-install.sh"
"$ROOT_DIR/scripts/test-agy-install.sh"
"$ROOT_DIR/scripts/test-pi-install.sh"
"$ROOT_DIR/scripts/test-sync-remote.sh"

echo "Config repository validation passed."
