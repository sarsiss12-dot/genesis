#!/usr/bin/env bash
set -euo pipefail
state=/workspace/scratch/q104-run/B1-state
while [[ ! -f "$state/logs/baseline-build.exit" ]]; do
  for step in candidate-ci candidate-verify baseline-ci; do
    [[ ! -f "$state/logs/$step.exit" ]] || [[ $(cat "$state/logs/$step.exit") == 0 ]] || exit 1
  done
  sleep 4
done
[[ $(cat "$state/logs/baseline-build.exit") == 0 ]]
export PLAYWRIGHT_BROWSERS_PATH=/workspace/scratch/ag02-browser
export E2E_URL=http://127.0.0.1:4195/
candidate=/workspace/scratch/q104-candidate
base=/workspace/scratch/q104-baseline
raw=$state/B1
mkdir -p "$raw"/ui/{first,retry,merged}
manifest() {
  local checkout=$1
  local target=$2
  local port=$3
  cd "$checkout"
  (
    cd dist
    find . -type f -print0 | sort -z | xargs -0 sha256sum
  ) > "$raw/$target-dist.sha256"
  {
    printf 'utc=%s\nurl=http://127.0.0.1:%s/\n' "$(date -u +%FT%TZ)" "$port"
    printf 'checkout=%s\nsourceTree=%s\nlockBlob=%s\n' "$(git rev-parse HEAD)" "$(git rev-parse HEAD:src)" "$(git rev-parse HEAD:package-lock.json)"
    printf 'e2eTree=%s\nlockFile=%s\n' "$(git rev-parse HEAD:e2e)" "$(sha256sum package-lock.json)"
    printf 'node=%s\nnpm=%s\n' "$(node --version)" "$(npm --version)"
    node -p '"playwright="+require("playwright/package.json").version'
    chromium --version
    printf 'distManifest=%s\n' "$(sha256sum "$raw/$target-dist.sha256" | cut -d ' ' -f 1)"
    git status --short --branch
  } > "$raw/$target-build.txt"
}
serve() {
  local checkout=$1
  local port=$2
  local target=$3
  cd "$checkout"
  if curl -fsS "http://127.0.0.1:$port/" > "$raw/$target-served-index.html" 2>/dev/null; then
    cmp dist/index.html "$raw/$target-served-index.html"
    printf '%s\n' 'Reused verified baseline listener' > "$raw/$target-server.txt"
    return
  fi
  nohup node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$port" --strictPort > "$raw/$target-server.txt" 2>&1 < /dev/null &
  printf '%s\n' "$!" > "$state/$target-server.pid"
  for ((attempt=0;attempt<30;attempt++)); do
    if curl -fsS "http://127.0.0.1:$port/" > "$raw/$target-served-index.html"; then break; fi
    sleep 1
  done
  cmp dist/index.html "$raw/$target-served-index.html"
}
manifest "$candidate" candidate 4195
manifest "$base" baseline 4194
serve "$candidate" 4195 candidate
serve "$base" 4194 baseline
{
  cat /etc/os-release
  uname -srvmo
  lscpu | awk '/Architecture:|CPU\(s\):|Model name:/'
  node -p 'require("node:os").availableParallelism()'
  cat /sys/fs/cgroup/{cpu.max,memory.max}
  free -h
} > "$raw/environment.txt"
cd "$candidate"
export UI_COMMIT=$(git rev-parse HEAD)
test "$UI_COMMIT" = 5e08bd471c723eb4e3af39c676e4fdbb7da06612
parts=(core pregame hud vehicles android f63 close k1 t11 k2 k21 k3 e1 e2 v1 v2 v3 l1 l11 b1 b2 yorunge uza1 uza1b uza1c uza1d uzanat yersecb yersecc yersecd yersece astnat ast ast11 kolnat kol gornat gor yas)
run_part() {
  local part=$1
  local group=$2
  local subdir="$raw/ui/$group/$part"
  local result="e2e/results/ui-part-$part.json"
  local rc=0
  mkdir -p "$subdir"
  if [[ -f "$result" ]]; then mv "$result" "$subdir/preexisting.json"; fi
  date -u +%FT%TZ > "$subdir/start.txt"
  UI_PART="$part" npm run e2e -- ui > "$subdir/stdout.txt" 2> "$subdir/stderr.txt" || rc=$?
  printf '%s\n' "$rc" > "$subdir/exit.txt"
  date -u +%FT%TZ > "$subdir/end.txt"
  if [[ -f "$result" ]]; then cp "$result" "$subdir/results.json"; fi
  printf '%s %s %s\n' "$group" "$part" "$rc"
}
merge() {
  local name=$1
  local location="$raw/ui/merged/$name"
  local code=0
  mkdir -p "$location/results"
  cp e2e/uiMerge.mjs "$location/uiMerge.mjs"
  for part in "${parts[@]}"; do
    if [[ -f "e2e/results/ui-part-$part.json" ]]; then cp "e2e/results/ui-part-$part.json" "$location/results/"; fi
  done
  node "$location/uiMerge.mjs" > "$location/stdout.txt" 2> "$location/stderr.txt" || code=$?
  printf '%s\n' "$code" > "$location/exit.txt"
  if [[ -f "$location/results/ui-results.json" ]]; then mv "$location/results/ui-results.json" "$location/results.json"; fi
}
for part in "${parts[@]}"; do run_part "$part" first; done
merge first
for part in "${parts[@]}"; do
  if [[ $(cat "$raw/ui/first/$part/exit.txt") != 0 ]] || [[ ! -f "$raw/ui/first/$part/results.json" ]]; then
    run_part "$part" retry
  fi
done
merge final
(
  cd dist
  sha256sum --quiet -c "$raw/candidate-dist.sha256"
)
printf '0\n' > "$state/logs/ui-stage.exit"
