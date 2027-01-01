#!/usr/bin/env bash
# Trusted orchestration, unprivileged runner. Never receives a persistent key.
set -euo pipefail

validate_paths() {
  local source=${1:?workspace} target=${2:?output} temp=${3:?temp root}
  [[ "$temp" == /* && "$temp" != */ && "$temp" != *'/../'* && "$temp" != *'/./'* ]]
  [[ "${source%/*}" == "$temp" && "${source##*/}" =~ ^tanik-mobile-qa-[A-Za-z0-9._-]+$ ]]
  [[ "${target%/*}" == "$temp" && "${target##*/}" =~ ^tanik-google-dev-[A-Za-z0-9._-]+$ ]]
}
if [[ ${1:-} == --check-paths ]]; then
  test "$#" = 4
  validate_paths "$2" "$3" "$4"
  exit 0
fi
workspace=${1:?workspace}
head=${2:?head}
tree=${3:?tree}
lock=${4:?lock digest}
output=${5:?private output directory}
sdk=${ANDROID_HOME:?Android SDK}
validate_paths "$workspace" "$output" "$RUNNER_TEMP"
test "$(git -C "$workspace" rev-parse HEAD)" = "$head"
test "$(git -C "$workspace" rev-parse 'HEAD^{tree}')" = "$tree"
test "$(sha256sum "$workspace/package-lock.json" | cut -d ' ' -f1)" = "$lock"
test -z "$(git -C "$workspace" status --porcelain=v1 --untracked-files=all)"

# The historical Cloud build needed roughly 9 GiB after a clean preflight.
# Hosted capacity is measured on the actual run; insufficient space stops early.
available=$(df -B1 --output=avail "$RUNNER_TEMP" | tail -n 1 | tr -d ' ')
printf 'Hosted preflight: CPUs=%s, disk_available_bytes=%s\n' "$(nproc)" "$available"
free -h | head -n 2
if (( available < 10000000000 )); then
  echo 'Hosted runner disk below reviewed Google development preflight.' >&2
  exit 1
fi
[[ -d "$output" && -O "$output" && ! -L "$output" ]]
test "$(realpath -e "$output")" = "$output"
test -z "$(find "$output" -mindepth 1 -print -quit)"
started=$(date +%s)
(
  while true; do
    printf '%s\t' "$(date -u +%FT%TZ)"
    df -B1 "$RUNNER_TEMP" | tail -n 1
    sleep 5
  done
) > "$output/disk.tsv" &
monitor=$!
trap 'kill "$monitor" 2>/dev/null || true' EXIT

cd "$workspace"
source "$GITHUB_WORKSPACE/scripts/native/prepare-google-dev-source.sh"
test "$(git rev-parse HEAD)" = "$head"
test "$(git rev-parse 'HEAD^{tree}')" = "$tree"
test "$(sha256sum package-lock.json | cut -d ' ' -f1)" = "$lock"

cd android
export GRADLE_OPTS='-Dorg.gradle.daemon=false -Dorg.gradle.vfs.watch=false'
./gradlew --max-workers=3 --console=plain :app:dependencies --configuration debugRuntimeClasspath --no-daemon > "$output/debug-dependencies.log" 2>&1
./gradlew --max-workers=3 --console=plain :app:dependencies --configuration releaseRuntimeClasspath --no-daemon > "$output/release-dependencies.log" 2>&1
./gradlew --max-workers=3 --console=plain :tanik-backup-google-candidate:compileDebugKotlin \
  :tanik-backup-google-candidate:compileReleaseKotlin --no-daemon > "$output/native-compile.log" 2>&1
./gradlew --max-workers=3 --console=plain :app:assembleDebug --no-daemon > "$output/assembleDebug.log" 2>&1

apk="$workspace/android/app/build/outputs/apk/debug/app-debug-unsigned.apk"
test -s "$apk"
install -m 600 "$apk" "$output/Tanik-debug.apk"
python3 "$GITHUB_WORKSPACE/scripts/native/verify-google-dev-apk.py" \
  --apk "$output/Tanik-debug.apk" --sdk "$sdk" \
  --debug-graph "$output/debug-dependencies.log" --release-graph "$output/release-dependencies.log" \
  --source "$workspace" --head "$head" --tree "$tree" --lock "$lock" \
  --output "$output/build-info.json"
test -z "$(git -C "$workspace" status --porcelain=v1 --untracked-files=no)"
python3 - "$output/disk.tsv" "$started" <<'PY'
from pathlib import Path
from time import time
import sys
rows=Path(sys.argv[1]).read_text().splitlines()
used=[int(row.split()[3]) for row in rows]
free=[int(row.split()[4]) for row in rows]
print(f'Android build duration_seconds={int(time())-int(sys.argv[2])} '
      f'disk_peak_used_bytes={max(used)} disk_minimum_available_bytes={min(free)}')
PY
echo 'Credential-free four-ABI Google development APK build passed.'
