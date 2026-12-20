#!/usr/bin/env bash
# Credential-free manual candidate build. Dedicated signing stays outside PR code.
set -euo pipefail
mode=${1:?Use build or verify}
repo=$(cd "$(dirname "$0")/../.." && pwd -P)
test "$(node -v)" = v24.22.3
test "$(npm -v)" = 11.19.1
test "${JAVA_HOME:?}" = /opt/tanik-jdk
test "${ANDROID_HOME:?}" = /opt/android-sdk
test -x "$ANDROID_HOME/build-tools/37.0.0/apksigner"
test -x "$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"

verify() {
  local directory=${1:?Private candidate directory required}
  test -d "$directory" && test ! -L "$directory"
  test -s "$directory/build-info.json"
  python3 - "$directory/build-info.json" > "$directory/.expected" <<'PY'
import json, re, sys
data=json.load(open(sys.argv[1], encoding='utf-8'))
for key, length in [('sourceHead',40),('sourceTree',40),('lockSha256',64)]:
    value=data.get(key)
    if not isinstance(value,str) or not re.fullmatch('[0-9a-f]{'+str(length)+'}',value): raise SystemExit(1)
    print(value)
PY
  mapfile -t expected < "$directory/.expected"
  rm -f "$directory/.expected"
  test "${#expected[@]}" = 3
  test "$(git -C "$repo" rev-parse HEAD)" = "${expected[0]}"
  test "$(git -C "$repo" rev-parse HEAD^{tree})" = "${expected[1]}"
  test "$(sha256sum "$repo/package-lock.json" | cut -d ' ' -f1)" = "${expected[2]}"
  python3 "$repo/scripts/native/verify-google-dev-apk.py" \
    --apk "$directory/Tanik-debug.apk" --sdk "$ANDROID_HOME" \
    --debug-graph "$directory/debug-dependencies.log" \
    --release-graph "$directory/release-dependencies.log" \
    --source "$repo" --head "${expected[0]}" --tree "${expected[1]}" --lock "${expected[2]}" \
    --output "$directory/reverified.json"
  cmp "$directory/build-info.json" "$directory/reverified.json"
  printf 'Candidate verified; dedicated signing and owner delivery remain separate.\n'
}

if [[ "$mode" == verify ]]; then
  test "$#" = 2
  verify "$2"
  exit 0
fi
test "$mode" = build && test "$#" = 3
head=$2
tree=$3
[[ "$head" =~ ^[a-f0-9]{40}$ && "$tree" =~ ^[a-f0-9]{40}$ ]]
test "$(git -C "$repo" rev-parse HEAD)" = "$head"
test "$(git -C "$repo" rev-parse HEAD^{tree})" = "$tree"
test -z "$(git -C "$repo" status --porcelain=v1 --untracked-files=no)"
free_bytes=$(df -B1 --output=avail "$repo" | tail -n 1 | tr -d ' ')
(( free_bytes >= 10000000000 )) || { printf 'At least 10 GB writable space is required.\n' >&2; exit 1; }
scratch_free=$(df -B1 --output=avail /tmp | tail -n 1 | tr -d ' ')
(( scratch_free >= 10000000000 )) || { printf 'At least 10 GB scratch space is required.\n' >&2; exit 1; }

scratch=$(mktemp -d /tmp/tanik-codespaces-android.XXXXXXXX)
readonly scratch
trap 'rm -rf -- "$scratch"' EXIT
export RUNNER_TEMP=$scratch GITHUB_WORKSPACE=$repo
workspace="$scratch/tanik-mobile-qa-$head"
git clone --shared --no-checkout "$repo" "$workspace" >/dev/null
git -C "$workspace" checkout --detach "$head" >/dev/null
test "$(git -C "$workspace" rev-parse HEAD^{tree})" = "$tree"
lock=$(sha256sum "$workspace/package-lock.json" | cut -d ' ' -f1)
output="$scratch/tanik-google-dev-$head"
bash "$repo/scripts/native/build-google-dev-apk.sh" "$workspace" "$head" "$tree" "$lock" "$output"

delivery="$HOME/tanik-private-artifacts/$head-$(date -u +%Y%m%dT%H%M%SZ)"
test ! -e "$delivery"
mkdir -p -m 700 "$HOME/tanik-private-artifacts" "$delivery"
chmod 700 "$HOME/tanik-private-artifacts" "$delivery"
for name in Tanik-debug.apk build-info.json debug-dependencies.log release-dependencies.log; do
  install -m 600 "$output/$name" "$delivery/$name"
done
verify "$delivery"
printf 'Private candidate directory: %s\n' "$delivery"
