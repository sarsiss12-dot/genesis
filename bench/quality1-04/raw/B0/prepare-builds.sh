#!/usr/bin/env bash
set -eu
state=/workspace/scratch/q104-run
export npm_config_cache=/workspace/scratch/ag02-npm
logged() {
  local label=$1
  shift
  local rc=0
  "$@" > "$state/logs/$label.txt" 2>&1 || rc=$?
  printf '%s\n' "$rc" > "$state/logs/$label.exit"
  return "$rc"
}
cd /workspace/scratch/q104-candidate
test "$(git rev-parse HEAD)" = 7a1453eec2311e2beeebc771ca05401512d191df
test -z "$(git status --porcelain)"
test ! -e dist
logged candidate-ci npm ci
logged candidate-verify npm run verify
cd /workspace/scratch/q104-baseline
test "$(git rev-parse HEAD)" = e3c3142dd71e77d68dcfc6bced50e334ef0e7f58
test -z "$(git status --porcelain)"
test ! -e dist
logged baseline-ci npm ci
logged baseline-build npm run build
