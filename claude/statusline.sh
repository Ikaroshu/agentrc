#!/usr/bin/env bash
# Claude Code status line: model + effort · directory · Git branch · 5-hour, weekly, and Fable weekly limits left
# and when each resets.

set -euo pipefail

input="$(cat)"
model="$(jq -r '.model.display_name' <<<"$input")"
effort="$(jq -r '.effort.level // empty' <<<"$input")"
cwd="$(jq -r '.workspace.current_dir' <<<"$input")"
# A jq filter turning {used: percent, resets: epoch seconds} into "98% left, resets 2:20 PM", rounded to the
# minute; a reset on another day adds its weekday. The status line redraws only on activity, so a clock time
# stays correct where a countdown would not.
left_filter='def left: "\(100 - .used | round)% left, resets \(.resets + 30 | if strflocaltime("%F") == (now | strflocaltime("%F")) then strflocaltime("%-I:%M %p") else strflocaltime("%a %-I:%M %p") end)";'
five_hour_left="$(jq -r "$left_filter"' .rate_limits.five_hour // empty | {used: .used_percentage, resets: .resets_at} | left' <<<"$input")"
weekly_left="$(jq -r "$left_filter"' .rate_limits.seven_day // empty | {used: .used_percentage, resets: .resets_at} | left' <<<"$input")"

# Claude Code does not pass per-model limits to the status line, so read them from the
# undocumented endpoint behind /usage, shared across sessions and refreshed at most once a minute.
# Machines where that endpoint rejects the login set CLAUDE_STATUSLINE_SKIP_FABLE in their local settings env.
fable_left=""
if [ -z "${CLAUDE_STATUSLINE_SKIP_FABLE:-}" ]; then
  usage_cache="${TMPDIR:-/tmp}/claude-statusline-usage.json"
  if [ ! -f "$usage_cache" ] || [ -n "$(find "$usage_cache" -mmin +1)" ]; then
    # Count attempts, not successes, so a failing endpoint is not retried on every redraw.
    touch "$usage_cache"
    token="$(security find-generic-password -s "Claude Code-credentials" -w | jq -r '.claudeAiOauth.accessToken')"
    usage="$(printf 'Authorization: Bearer %s\n' "$token" | curl -fsS --max-time 3 -H @- \
      -H "anthropic-beta: oauth-2025-04-20" https://api.anthropic.com/api/oauth/usage)"
    printf '%s\n' "$usage" >"$usage_cache.$$"
    mv "$usage_cache.$$" "$usage_cache"
  fi
  # The endpoint gives reset times in UTC ("2026-12-11T22:59:59.657650+00:00").
  fable_left="$(jq -r "$left_filter"' .limits[] | select(.kind == "weekly_scoped" and .scope.model.display_name == "Fable")
    | {used: .percent, resets: (.resets_at[:19] + "Z" | fromdateiso8601)} | left' "$usage_cache")"
fi

# Drop the context-size suffix, e.g. "Opus 5.5 (1M context)" -> "Opus 5.5".
parts=("${model% (*}${effort:+ $effort}")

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

if [ -n "$fable_left" ]; then
  parts+=("Fable $fable_left")
fi

line="${parts[0]}"
for part in "${parts[@]:1}"; do
  line+=" · $part"
done
printf '%s\n' "$line"
