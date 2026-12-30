# Agent Config Repository

This repository contains portable Codex, Claude Code, Antigravity (`agy`), and pi configuration, not an application or package-managed build.

## Layout

- `AGENTS.md` — repository-maintenance instructions.
- `codex/` — Codex's `AGENTS.md` (cross-project instructions), `config.toml` (baseline merged into machine-local config), `agents/*.toml` (native roles copied as regular files to `~/.codex/agents/`; `implementer` and `reviewer` set no model, so they inherit the session's), `label-model.sh` (a prompt hook that gives the Herdr app the session's model and effort; each machine must trust it once with `/hooks`), `skills/` (installed into `~/.agents/skills/`), `install.sh`, and `sync-remote.sh`.
- `claude/` — Claude Code's `AGENTS.md` (installed as `~/.claude/CLAUDE.md`, because Claude Code does not load a user-level `AGENTS.md`), `settings.json` (baseline merged into `~/.claude/settings.json`), `statusline.sh`, `herdr-resume.py` (a session-start hook that reports the session's resume command to herdr-core over OSC 7577, so a restart restores the session instead of a bare shell; Codex reports its own from 0.177), `agents/*.md` (`implementer.md` and `reviewer.md` serve the `build` skill; `Explore.md` and `general-purpose.md` replace the built-ins of those names to set their model and effort), `skills/`, `install.sh`, and `sync-remote.sh`.
- `agy/` — Antigravity CLI's `AGENTS.md` (installed as `~/.gemini/config/AGENTS.md`), `settings.json` (baseline merged into `~/.gemini/antigravity-cli/settings.json`), `statusline.sh` (labels the Herdr terminal with model/effort and Gemini limits, and invokes `herdr-resume.py` to report `agy --resume` over OSC 7577; outside Herdr it renders the status line), `herdr-resume.py`, `agents/*.md` (`implementer.md` and `reviewer.md` serve the `build` skill and inherit the session model), `skills/` (installed into `~/.gemini/config/skills/`), `install.sh`, and `sync-remote.sh`.
- `pi/` — pi's `AGENTS.md`, `models.json` (the `local/localLLM` provider entry matching `~/Projects/LocalLLM`), `settings.json` (baseline merged into `~/.pi/agent/settings.json`; defaults to `local/localLLM`, pins pi packages, and excludes Codex's `~/.agents/skills`, which pi would otherwise load), `extensions/*.ts`, `web-search.json`, `skills/`, and `install.sh`. pi runs on this Mac only (remote machines do not serve LocalLLM), so never sync it. `auth.json` (keys from Keychain) and `memory/` (per-project memory kept by `extensions/memory.ts`) are machine-local.
- `herdr-app/` — Herdr app mods, layout, theme, key bindings, and settings for this Mac only; `herdr-app/install.sh`, run with the app open, copies the mods, layout, and theme into `~/.config/herdr-app/`, merges `keys.json` and `settings.json`, and switches to the `main-titled` layout when another shows. File View renders Mermaid fences locally with Node.js. The installer uses npm to install the pinned renderer under `data/file-view/mermaid/` on first use or a pin change. Remote machines run only herdr-core, so never sync these.
- `scripts/` — validation and config-merge helpers.
- `archive/` — inert documentation snapshots only. Follow their read-only inspection instructions; never extract, execute, source, install, sync, or copy them into active configuration.

## Common Commands

Installation and sync require `python3` with the standard-library `tomllib` module (Python 3.11+). Config merging preserves machine-only values within shared tables or objects; repository settings override matching keys, except that Claude and pi settings lists append missing repository entries to machine entries (removing a repository entry does not remove it from machines), and a pi package pin replaces the machine's entry for the same package. Merged files use normalized TOML or JSON formatting and omit source comments.

Codex TUI preferences are machine-local; keep `[tui]` out of the portable baseline so deployment preserves each machine's customizations.

```bash
./install.sh
./sync-remote.sh <ssh-host>
./codex/install.sh
./codex/sync-remote.sh <ssh-host>
./claude/install.sh
./claude/sync-remote.sh <ssh-host>
./agy/install.sh
./agy/sync-remote.sh <ssh-host>
./pi/install.sh
./herdr-app/install.sh
./scripts/validate-config.sh
```

Prefer the root entrypoints for machine setup (`./install.sh` installs all four harnesses locally; `./sync-remote.sh` syncs Codex, Claude Code, and Antigravity); use the per-harness scripts directly when appropriate. Validate after every config change.

## Editing Rules

- Keep cross-project behavioral instructions in `codex/AGENTS.md`, `claude/AGENTS.md`, `agy/AGENTS.md`, and `pi/AGENTS.md`; keep repository-maintenance instructions here. Claude, Antigravity, and Codex share one workflow: their files are identical except for `## Codex Runtime` (Codex's tool mechanics) and `## Antigravity Presentation` (Antigravity's output formatting). pi's file differs only in Development Workflow, because pi has no subagents and handles basic tasks as a fallback. Do not add a separate `CLAUDE.md` source.
- Keep each harness self-contained: skills under `<harness>/skills/` and roles or subagents under `<harness>/agents/` as regular harness-owned files; add no shared or compatibility paths. Claude, Antigravity, and Codex have the same skills, byte for byte, and the same `implementer` and `reviewer` instructions, so write skills without harness-specific names or tool calls and put those mechanics in `## Codex Runtime`. pi has only `herdr`. Validation fails when shared copies differ.
- Install and sync must preserve machine-specific config and settings, project trust, notices, marketplaces, plugins, permissions, environment values, skill paths, app-managed settings, unrelated rules, skills, or subagents.
- Paths inside portable config should prefer `~/` when the harness supports it. Absolute paths are acceptable only for machine-local state that the harness itself records.
- Shell scripts use `set -euo pipefail` and remain simple enough to review without a framework.

## Instruction Authoring

- A line earns its place only if a capable model would otherwise get it wrong here: personal policy, a repository requirement, or a known failure. Leave out standard tool usage and general advice, and explain why only where a rule would otherwise look arbitrary.
- Keep durable cross-project preferences and stage routing in `AGENTS.md`; keep stage-specific mechanics in the owning skill and role-specific obligations in the native role. Keep each rule in one place. Do not restate an installed tool manual in a skill.
- Write short, discriminating skill descriptions in the third person that say what the skill does and when to use it. Preserve real requirements and authorization boundaries.
- Keep short skills self-contained. Use linked references for substantial conditional detail and load only the relevant reference.

## Testing

There is no app test suite. `./scripts/validate-config.sh` checks topology, permissions, syntax, role and subagent definitions, config merging, local installation, and remote-sync behavior for all four harnesses.

## Git Workflow

- Assume work in this repository is trivial under the cross-project development workflow unless the user asks for a build. Work on `main`; once the plan is approved, validate, commit, and push `main` to `origin` without separate authorization.
- Run `./scripts/validate-config.sh` before committing. Never install or sync from a feature worktree.
- After a merge or direct commit on `main`, run `./install.sh` from main without separate authorization, plus `./herdr-app/install.sh` on this Mac when `herdr-app/` changed. Edit the mods here, not in `~/.config/herdr-app/`, so installation does not overwrite live edits. Verify local active files match committed sources without disturbing unrelated state. When changes affect roles, dispatch, or installation, start fresh installed-role canaries for each affected harness. Fix canary failures forward; never leave installation pointing at a deleted worktree. Install and sync do not remove a deleted skill, so remove its installed copies by hand on each machine.
