#!/usr/bin/env bash
set -euo pipefail
state=/workspace/scratch/q104-run
branch=/workspace/genesis-q1-04
testdir=/workspace/scratch/q104-candidate
previous=7a1453eec2311e2beeebc771ca05401512d191df
revision=5e08bd471c723eb4e3af39c676e4fdbb7da06612
next="$state/B1-state"
mkdir -p "$next/logs" "$next/B1"
cp "$state/logs"/baseline-{ci,build}.{exit,txt} "$next/logs/"
export npm_config_cache=/workspace/scratch/ag02-npm
export Q1_CHROMIUM=/usr/bin/chromium

cd "$testdir"
git switch --detach "$revision"
test "$(git rev-parse HEAD)" = "$revision"
test -z "$(git status --porcelain)"
run() {
  local label=$1
  shift
  local rc=0
  "$@" > "$next/logs/$label.txt" 2> "$next/logs/$label.stderr" || rc=$?
  printf '%s\n' "$rc" > "$next/logs/$label.exit"
  return "$rc"
}
run candidate-ci npm ci
run candidate-verify npm run verify

# Keep baseline on the already measured port and the new candidate on the same localhost port.
python3 - "$state/full-ui.sh" "$next/full-ui.sh" "$next" "$revision" <<'PY'
from pathlib import Path
import sys
old,new,folder,rev=sys.argv[1:]
s=Path(old).read_text().replace('state=/workspace/scratch/q104-run', 'state='+folder)
s=s.replace('raw=$state/B0', 'raw=$state/B1').replace('7a1453eec2311e2beeebc771ca05401512d191df',rev)
s=s.replace('  nohup node node_modules/vite/bin/vite.js preview', '''  if curl -fsS "http://127.0.0.1:$port/" > "$raw/$target-served-index.html" 2>/dev/null; then
    cmp dist/index.html "$raw/$target-served-index.html"
    printf '%s\\n' 'Reused verified baseline listener' > "$raw/$target-server.txt"
    return
  fi
  nohup node node_modules/vite/bin/vite.js preview''')
Path(new).write_text(s)
PY
run ui-run bash "$next/full-ui.sh"
printf '0\n' > "$next/logs/build-and-ui.exit"
