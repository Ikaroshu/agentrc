#!/usr/bin/env bash
# Codex prompt hook: labels the herdr-core terminal with the session's model and effort, which the Herdr app shows in
# the pane header.

set -euo pipefail

input="$(cat)"
# Sub-agents run this hook too, in the main session's terminal.
if [ -z "${HC_TERMINAL_ID:-}" ] || [ -n "$(jq -r '.agent_id // empty' <<<"$input")" ]; then
  exit 0
fi

model="$(jq -r '.model' <<<"$input")"
# Hooks are not given the effort; Codex logs it for each turn before running this hook.
transcript="$(jq -r '.transcript_path // "/dev/null"' <<<"$input")"
effort="$(sed -n '/"type":"turn_context"/p' "$transcript" | tail -1 | jq -r '.payload.effort // empty')"
hc label "$HC_TERMINAL_ID" "codex.model=$model${effort:+ $effort}" >/dev/null
