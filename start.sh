#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
export PORT

/usr/bin/time -p cargo build
/usr/bin/time -p mkdir -p dist
/usr/bin/time -p cp -f index.html style.css game.js dist/

if [[ -n "${OPENCODE_WEB_DIR:-}" ]]; then
  metadata_dir="$OPENCODE_WEB_DIR"
else
  metadata_dir="/home/runner/work/_temp/omgithub-web"
fi
/usr/bin/time -p mkdir -p "$metadata_dir"
/usr/bin/time -p python3 - <<'PY'
import json, os
project = "/home/runner/work/PlayGround/PlayGround"
metadata = {
    "project": project,
    "directory": os.path.join(project, "dist"),
}
metadata_dir = os.environ.get("OPENCODE_WEB_DIR") or "/home/runner/work/_temp/omgithub-web"
with open(os.path.join(metadata_dir, "deployment-output.json"), "w", encoding="utf-8") as f:
    json.dump(metadata, f)
PY

exec /usr/bin/time -p ./target/debug/eldor
