#!/usr/bin/env bash
set -euo pipefail
state=/workspace/scratch/q104-run
next="$state/B1-state"
branch=/workspace/genesis-q1-04
raw="$next/B1"
candidate=/workspace/scratch/q104-candidate
export Q1_REV=5e08bd471c723eb4e3af39c676e4fdbb7da06612
export Q1_BASE_REV=e3c3142dd71e77d68dcfc6bced50e334ef0e7f58
export Q1_CHROMIUM=/usr/bin/chromium
while [[ ! -f "$next/logs/build-and-ui.exit" ]]; do
  for step in candidate-ci candidate-verify ui-run; do
    [[ ! -f "$next/logs/$step.exit" ]] || [[ $(cat "$next/logs/$step.exit") == 0 ]] || exit 1
  done
  sleep 8
done
cd "$branch"
python3 - "$raw" <<'PY'
import json, hashlib, subprocess, sys
from pathlib import Path
from urllib.parse import quote
folder=Path(sys.argv[1])
result={}
for kind,source in [('base','baseline'),('candidate','candidate')]:
    items=dict(s.split('=',1) for s in (folder/f'{source}-build.txt').read_text().splitlines() if '=' in s)
    files={}
    for line in (folder/f'{source}-dist.sha256').read_text().splitlines():
        expected, name=line.split('  ',1)
        response=subprocess.check_output(['curl','-fsS','--max-time','10',items['url']+quote(name.removeprefix('./'),safe='/')])
        actual=hashlib.sha256(response).hexdigest()
        assert expected==actual,(kind,name)
        files[name]=actual
    result[kind]={k:items[k] for k in ('checkout','sourceTree','e2eTree','lockBlob','url','node','npm','playwright')}
    result[kind]['manifest']=items['distManifest']
    result[kind]['servedFiles']=files
(folder/'identity.json').write_text(json.dumps(result,indent=2)+'\n')
PY
run() {
  local label=$1
  shift
  local rc=0
  "$@" > "$next/logs/$label.txt" 2> "$next/logs/$label.stderr" || rc=$?
  printf '%s\n' "$rc" > "$next/logs/$label.exit"
}
run coverage python3 bench/quality1-04/ui_coverage.py --raw "$raw" --archive bench/quality1/tests/ui-baseline.json \
    --expected-build "$Q1_REV" --output "$raw/ui-coverage.json"
export Q104_RUN_CHECKOUT="$candidate"
export Q104_TARGET_OUT="$raw/targets"
export Q104_SHOTS="$raw/shots/targeted"
run targets bash "$branch/bench/quality1-04/replay_targets.sh"

# If a target still fails, leave performance explicitly queued for review rather than measuring a different build.
if [[ $(cat "$next/logs/targets.exit") != 0 ]]; then
  printf '%s\n' 'Targeted evidence requires review before the long performance matrix.' > "$next/logs/performance-pending.txt"
  exit 0
fi
export Q104_IDENTITY="$raw/identity.json"
export Q104_PERF_OUT="$raw/performance"
export Q104_SHOTS="$raw/shots/performance"
for kind in candidate baseline; do
  (cd "/workspace/scratch/q104-$kind/dist" && sha256sum --quiet -c "$raw/$kind-dist.sha256")
done
run performance node "$candidate/bench/quality1-04/performance.mjs"
run performance-summary python3 "$branch/bench/quality1-04/performance_summary.py" "$raw/performance" "$raw/performance-summary.json"
