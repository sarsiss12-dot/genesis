#!/usr/bin/env bash
# Run from the separate test checkout after its whole UI gate, publishing into a separate evidence directory.
set -euo pipefail

: "${Q104_RUN_CHECKOUT:?set the tested checkout directory}"
: "${Q104_TARGET_OUT:?set an unused raw target output directory}"
: "${Q104_SHOTS:?set a separate screenshot output directory}"
: "${Q1_BASE_REV:?set the exact baseline checkout}"
: "${Q1_REV:?set the exact candidate checkout}"

scripts=$(cd "$(dirname "$0")" && pwd)
cd "$Q104_RUN_CHECKOUT"
test "$(git rev-parse HEAD)" = "$Q1_REV"
test ! -e "$Q104_TARGET_OUT"
mkdir -p "$Q104_TARGET_OUT"/{logs,archive-driver,interaction}
mkdir -p "$Q104_SHOTS"/{before,after,interaction}
new=bench/quality1-04-target-work
mkdir -p "$new/baseline"
cp "$scripts/interaction.mjs" "$new/"
# Preserve the archived script semantics and redirect just its screenshot destination.
python3 - "$new" "$Q104_SHOTS" <<'PY'
import sys
from pathlib import Path
folder, images = map(Path, sys.argv[1:])
for driver in ('panel', 'pregame', 'early', 'compare', 'save'):
    source = Path('bench/quality1', driver + '.mjs')
    text = source.read_text().replace('../../docs/screenshots/GENESIS-QUALITY-1/', images.resolve().as_uri() + '/')
    (folder / source.name).write_text(text)
PY

failed=0
run() {
  local step=$1
  shift
  local status=0
  "$@" > "$Q104_TARGET_OUT/logs/$step.stdout.txt" 2> "$Q104_TARGET_OUT/logs/$step.stderr.txt" || status=$?
  printf '%s\n' "$status" > "$Q104_TARGET_OUT/logs/$step.exit"
  printf '%s %s\n' "$step" "$status"
  if [[ $status != 0 ]]; then failed=1; fi
}
base=$Q1_BASE_REV
candidate=$Q1_REV
base_url=${Q1_BASE_URL:-http://127.0.0.1:4194/}
candidate_url=${Q1_URL:-http://127.0.0.1:4195/}
run baseline-panel env Q1_REV="$base" Q1_URL="$base_url" node "$new/panel.mjs" --baseline
run panel env Q1_REV="$candidate" Q1_URL="$candidate_url" node "$new/panel.mjs" --broad
run pregame env Q1_REV="$candidate" Q1_URL="$candidate_url" node "$new/pregame.mjs"
run baseline-early env Q1_REV="$base" Q1_URL="$base_url" node "$new/early.mjs" --baseline
run early env Q1_REV="$candidate" Q1_URL="$candidate_url" node "$new/early.mjs"
run compare node "$new/compare.mjs"
run baseline-sea env Q1_REV="$base" Q1_URL="$base_url" node "$new/early.mjs" --sea-finish --baseline
run sea env Q1_REV="$candidate" Q1_URL="$candidate_url" node "$new/early.mjs" --sea-finish
for test in guided cancel shortage double tech; do
  args=("--$test")
  if [[ $test != guided && $test != tech ]]; then args=(--guided "--$test"); fi
  run "$test" env Q1_REV="$candidate" Q1_URL="$candidate_url" node "$new/early.mjs" "${args[@]}"
done
run save env Q1_REV="$candidate" Q1_URL="$candidate_url" Q1_BASE_URL="$base_url" node "$new/save.mjs"
cp -r "$new/baseline" "$Q104_TARGET_OUT/archive-driver/"
find "$new" -maxdepth 1 -name '*.json' -exec cp '{}' "$Q104_TARGET_OUT/archive-driver/" \;
for mode in natural fixture; do
  run "$mode" env Q104_SHOTS="$Q104_SHOTS/interaction" Q104_TARGET_OUT="$Q104_TARGET_OUT/interaction" \
    Q1_REV="$candidate" Q1_URL="$candidate_url" node "$new/interaction.mjs" "--$mode-only"
done
exit "$failed"
