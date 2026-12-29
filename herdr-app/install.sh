#!/usr/bin/env bash

set -euo pipefail

# Sets up this Mac's Herdr app from the repository, with the app running (its first launch creates
# keys.json). Copies the managed mods, layout, and theme into the app home, merges the managed keys and
# settings into its keys.json and settings.json, and shows the managed layout. The app reloads them
# on save; other mods, layouts, keys, settings, and the app's own state are left alone.
SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_HOME="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
LAYOUT=main-titled

# Keep the renderer private to File View. Only the first install or a pin change needs npm.
renderer="$APP_HOME/data/file-view/mermaid"
mermaid=13.0.0
mkdir -p -m 700 "$renderer"
if [[ ! -f "$renderer/node_modules/mermaid/package.json" ]] ||
   [[ "$(node -p 'require(process.argv[1]).version' "$renderer/node_modules/mermaid/package.json")" != "$mermaid" ]]; then
  npm install --prefix "$renderer" --no-save --package-lock=false --ignore-scripts --no-audit --no-fund "mermaid@$mermaid"
fi
cp "$SOURCE_DIR/mermaid.mjs" "$renderer/"
# Reloading the mod skips View.close(), so discard its temporary preview files here.
rm -f "$renderer"/preview-*.json "$renderer"/preview-*.json-*.svg

cp -R "$SOURCE_DIR/mods" "$SOURCE_DIR/layouts" "$SOURCE_DIR/themes" "$APP_HOME/"
python3 - "$SOURCE_DIR" "$APP_HOME" <<'PY'
import json
import sys
from pathlib import Path

source, home = Path(sys.argv[1]), Path(sys.argv[2])
keys = json.loads((home / "keys.json").read_text())
for section, bindings in json.loads((source / "keys.json").read_text()).items():
    keys.setdefault(section, {}).update(bindings)
(home / "keys.json").write_text(json.dumps(keys, indent=2) + "\n")

# A new app home may have no settings.json yet.
target = home / "settings.json"
settings = json.loads(target.read_text()) if target.exists() else {}
settings.update(json.loads((source / "settings.json").read_text()))
target.write_text(json.dumps(settings, indent=2) + "\n")
PY

# Switching rebuilds the window's blocks, so only when another layout shows.
if ! herdr-app status | grep -q "\"layout\": \"$LAYOUT\""; then
  herdr-app do layout.switch --name "$LAYOUT"
fi
