#!/usr/bin/env bash
# Antigravity CLI status line: model + effort · directory · Git branch · 5-hour and weekly limits left and when each
# resets. In a herdr-core terminal it prints nothing, so Antigravity hides the row: the Herdr app shows the model in
# the pane header and the limits in the usage card from the terminal's labels, and herdr-resume.py registers the
# session's resume command over OSC 7577.

set -euo pipefail

input="$(cat)"
model="$(jq -r '.model.display_name // empty' <<<"$input")"
effort="$(jq -r '.model.effort // empty' <<<"$input")"
# Normalize "Gemini Neon (High)" + effort "high" to "Gemini Neon high"; keep labels without an effort level intact.
if [ -n "$model" ] && [ -n "$effort" ]; then
  model_effort="${model% (*} $effort"
else
  model_effort="$model"
fi

# Convert Antigravity's quota buckets into {five_hour, seven_day} with {used_percentage, resets_at} (epoch seconds),
# matching the shape Herdr's usage card reads from terminal labels.
limits_filter='def bucket($b):
  if $b and ($b.remaining_fraction != null) then
    {
      used_percentage: ((1 - $b.remaining_fraction) * 100),
      resets_at: (if ($b.reset_time // "") != "" then (try ($b.reset_time | sub("\\.[0-9]+Z$"; "Z") | fromdateiso8601) catch null) else null end)
    }
  else null end;
  (.quota // {}) as $q
  | {five_hour: bucket($q["gemini-5h"]), seven_day: bucket($q["gemini-weekly"])}
  | if .five_hour == null and .seven_day == null then empty else . end'

if [ -n "${HC_TERMINAL_ID:-}" ]; then
  labels=()
  if [ -n "$model_effort" ]; then
    labels+=("agy.model=$model_effort")
  fi
  limits="$(jq -c "$limits_filter" <<<"$input")"
  if [ -n "$limits" ]; then
    labels+=("agy.limits=$limits")
  fi

  cache_dir="${TMPDIR:-/tmp}"
  if [ "${#labels[@]}" -gt 0 ]; then
    label_cache="$cache_dir/agy-herdr-labels-${HC_TERMINAL_ID}"
    label_sig="$(printf '%s\n' "${labels[@]}")"
    if [ ! -f "$label_cache" ] || [ "$(cat "$label_cache" 2>/dev/null || true)" != "$label_sig" ]; then
      hc label "$HC_TERMINAL_ID" "${labels[@]}" >/dev/null
      printf '%s' "$label_sig" >"$label_cache"
    fi
  fi

  if [ -n "${OSC7577_TOKEN:-}" ]; then
    conv_id="$(jq -r '.conversation_id // .session_id // empty' <<<"$input")"
    cwd="$(jq -r '.workspace.current_dir // .cwd // empty' <<<"$input")"
    if [ -n "$conv_id" ] && [ -n "$cwd" ]; then
      resume_cache="$cache_dir/agy-herdr-resume-${HC_TERMINAL_ID}"
      resume_sig="$conv_id|$cwd"
      now="$(date +%s)"
      prev_sig=""
      prev_ts=0
      if [ -f "$resume_cache" ]; then
        IFS=$'\t' read -r prev_ts prev_sig <"$resume_cache" || true
      fi
      if [ "$prev_sig" != "$resume_sig" ] || [ $((now - prev_ts)) -ge 60 ]; then
        python3 ~/.gemini/antigravity-cli/herdr-resume.py "$conv_id" "$cwd" || true
        printf '%s\t%s\n' "$now" "$resume_sig" >"$resume_cache"
      fi
    fi
  fi
  exit 0
fi

cwd="$(jq -r '.workspace.current_dir // .cwd // empty' <<<"$input")"
left_filter='def left:
  if . == null or .used_percentage == null then empty
  elif .resets_at == null then "\(100 - .used_percentage | round)%"
  else (.resets_at + 30) as $t
    | "\(100 - .used_percentage | round)% ↻\(if ($t | strflocaltime("%F")) == (now | strflocaltime("%F")) then "" else ($t | strflocaltime("%a ")) end)\($t | strflocaltime("%-I:%M%p") | ascii_downcase | sub(":00"; ""))"
  end;'
limits="$(jq -c "$limits_filter" <<<"$input")"
five_hour_left=""
weekly_left=""
if [ -n "$limits" ]; then
  five_hour_left="$(jq -r "$left_filter"' .five_hour | left' <<<"$limits")"
  weekly_left="$(jq -r "$left_filter"' .seven_day | left' <<<"$limits")"
fi

parts=()
if [ -n "$model_effort" ]; then
  parts+=("$model_effort")
fi

if [ -n "$cwd" ]; then
  case "$cwd" in
    "$HOME" | "$HOME"/*) parts+=("~${cwd#"$HOME"}") ;;
    *) parts+=("$cwd") ;;
  esac
  branch="$(git -C "$cwd" --no-optional-locks branch --show-current 2>/dev/null || true)"
  if [ -n "$branch" ]; then
    parts+=("$branch")
  fi
fi

if [ -n "$five_hour_left" ]; then
  parts+=("5h $five_hour_left")
fi

if [ -n "$weekly_left" ]; then
  parts+=("weekly $weekly_left")
fi

if [ "${#parts[@]}" -eq 0 ]; then
  exit 0
fi

line="${parts[0]}"
for part in "${parts[@]:1}"; do
  line+=" · $part"
done
printf '%s\n' "$line"
