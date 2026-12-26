#!/usr/bin/env bash
# Claude Code status line: model + effort · directory · Git branch · 5-hour and weekly limits left and when each
# resets. In a herdr-core terminal it prints nothing, so Claude hides the row: the Herdr app shows all of this from
# the terminal's labels, the model in the pane header and the limits in the usage card.

set -euo pipefail

input="$(cat)"
model="$(jq -r '.model.display_name' <<<"$input")"
effort="$(jq -r '.effort.level // empty' <<<"$input")"
# Drop the context-size suffix, e.g. "Opus 5.5 (1M context)" -> "Opus 5.5".
model_effort="${model% (*}${effort:+ $effort}"

if [ -n "${HC_TERMINAL_ID:-}" ]; then
  labels=("claude.model=$model_effort")
  limits="$(jq -c '.rate_limits // empty | {five_hour, seven_day}' <<<"$input")"
  if [ -n "$limits" ]; then
    labels+=("claude.limits=$limits")
  fi
  hc label "$HC_TERMINAL_ID" "${labels[@]}" >/dev/null
  exit 0
fi

cwd="$(jq -r '.workspace.current_dir' <<<"$input")"
# A jq filter turning {used: percent, resets: epoch seconds} into the percent left and the reset time, e.g.
# "98% ↻2:20pm" or "98% ↻Fri 6pm", rounded to the minute; a reset on another day adds its weekday. The status line
# redraws only on activity, so a clock time stays correct where a countdown would not.
left_filter='def left: (.resets + 30) as $t
  | "\(100 - .used | round)% ↻\(if ($t | strflocaltime("%F")) == (now | strflocaltime("%F")) then "" else ($t | strflocaltime("%a ")) end)\($t | strflocaltime("%-I:%M%p") | ascii_downcase | sub(":00"; ""))";'
five_hour_left="$(jq -r "$left_filter"' .rate_limits.five_hour // empty | {used: .used_percentage, resets: .resets_at} | left' <<<"$input")"
weekly_left="$(jq -r "$left_filter"' .rate_limits.seven_day // empty | {used: .used_percentage, resets: .resets_at} | left' <<<"$input")"

parts=("$model_effort")

case "$cwd" in
  "$HOME" | "$HOME"/*) parts+=("~${cwd#"$HOME"}") ;;
  *) parts+=("$cwd") ;;
esac

branch="$(git -C "$cwd" --no-optional-locks branch --show-current 2>/dev/null || true)"
if [ -n "$branch" ]; then
  parts+=("$branch")
fi

if [ -n "$five_hour_left" ]; then
  parts+=("5h $five_hour_left")
fi

if [ -n "$weekly_left" ]; then
  parts+=("weekly $weekly_left")
fi

line="${parts[0]}"
for part in "${parts[@]:1}"; do
  line+=" · $part"
done
printf '%s\n' "$line"
