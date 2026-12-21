#!/usr/bin/env bash
# Trusted orchestration, unprivileged runner. Never receives a persistent key.
set -euo pipefail

validate_paths() {
  local source=${1:?workspace} target=${2:?output} temp=${3:?temp root}
  [[ "$source" == "$temp"/tanik-mobile-qa-* ]]
  [[ "$target" == "$temp"/tanik-google-dev-* ]]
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
test "$(git -C "$workspace" rev-parse HEAD^{tree})" = "$tree"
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
mkdir -m 700 "$output"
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
cache=$(mktemp -d "$RUNNER_TEMP/tanik-google-npm.XXXXXXXX")
chmod 700 "$cache"
: > "$cache/user.npmrc"
: > "$cache/global.npmrc"
npm ci --ignore-scripts --no-audit --no-fund --cache "$cache" \
  --registry=https://registry.npmjs.org --userconfig="$cache/user.npmrc" --globalconfig="$cache/global.npmrc"
npx expo install --check
test "$(git rev-parse HEAD)" = "$head"
test "$(git rev-parse HEAD^{tree})" = "$tree"
test "$(sha256sum package-lock.json | cut -d ' ' -f1)" = "$lock"
test -z "$(git status --porcelain=v1 --untracked-files=all)"

export TANIK_BACKUP_GOOGLE_NATIVE=1
export TANIK_GOOGLE_ANDROID_CLIENT_ID=335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com
export TANIK_GOOGLE_IOS_CLIENT_ID=335172208695-k93ac85nov4ba97pvkkb9c54b7tjf3i8.apps.googleusercontent.com
export TANIK_GOOGLE_WEB_CLIENT_ID=335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com
export TANIK_EXPO_GO_PREVIEW=0
export EXPO_NO_DOTENV=1
export EXPO_NO_TELEMETRY=1
npx expo prebuild --platform android --clean --no-install
test "$(git rev-parse HEAD)" = "$head"
test "$(git rev-parse HEAD^{tree})" = "$tree"
test -z "$(git status --porcelain=v1 --untracked-files=no)"
grep -Fqx 'distributionUrl=https\://services.gradle.org/distributions/gradle-9.4.1-bin.zip' android/gradle/wrapper/gradle-wrapper.properties
test "$(sha256sum android/gradle/wrapper/gradle-wrapper.jar | cut -d ' ' -f1)" = b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13
gradle_properties=android/gradle/wrapper/gradle-wrapper.properties
gradle_zip_sha=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb
if grep -q '^distributionSha256Sum=' "$gradle_properties"; then
  grep -Fxq "distributionSha256Sum=$gradle_zip_sha" "$gradle_properties"
else
  printf '\ndistributionSha256Sum=%s\n' "$gradle_zip_sha" >> "$gradle_properties"
fi

cd android
./gradlew :app:dependencies --configuration debugRuntimeClasspath --no-daemon > "$output/debug-dependencies.log" 2>&1
./gradlew :app:dependencies --configuration releaseRuntimeClasspath --no-daemon > "$output/release-dependencies.log" 2>&1
./gradlew :tanik-backup-google-candidate:compileDebugKotlin \
  :tanik-backup-google-candidate:compileReleaseKotlin --no-daemon > "$output/native-compile.log" 2>&1
./gradlew :app:assembleDebug --no-daemon > "$output/assembleDebug.log" 2>&1

apk="$workspace/android/app/build/outputs/apk/debug/app-debug.apk"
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
print(f'Hosted build duration_seconds={int(time())-int(sys.argv[2])} '
      f'disk_peak_used_bytes={max(used)} disk_minimum_available_bytes={min(free)}')
PY
echo 'Credential-free four-ABI Google development APK build passed.'
