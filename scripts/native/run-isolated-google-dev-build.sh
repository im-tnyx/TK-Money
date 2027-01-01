#!/usr/bin/env bash
# Authenticated main orchestration. The build UID receives only a disposable
# public checkout and cannot write the trusted runner's output channel.
set -euo pipefail
umask 077

source_dir=$(realpath -e "${1:?selected source}")
head=${2:?source HEAD}; tree=${3:?source tree}; lock=${4:?lock digest}
trusted=$(realpath -e "${GITHUB_WORKSPACE:?trusted checkout}")
trusted_git=$(realpath -e "$(git -C "$trusted" rev-parse --absolute-git-dir)")
runner_temp=$(realpath -e "${RUNNER_TEMP:?runner temp}")
runner_uid=$(id -u); runner_gid=$(id -g)
[[ "${source_dir%/*}" == "$runner_temp" && "${source_dir##*/}" =~ ^tanik-mobile-qa-[A-Za-z0-9]+$ ]]
[[ "$trusted" != "$source_dir" && "$head" == "$GITHUB_SHA" ]]
[[ "$head" =~ ^[0-9a-f]{40}$ && "$tree" =~ ^[0-9a-f]{40}$ && "$lock" =~ ^[0-9a-f]{64}$ ]]
[[ "$GITHUB_RUN_ID" =~ ^[1-9][0-9]*$ && "$GITHUB_RUN_ATTEMPT" == 1 ]]
test "$(stat -c '%u:%g' "$trusted")" = "$runner_uid:$runner_gid"
test "$(stat -c '%u:%g' "$trusted_git")" = "$runner_uid:$runner_gid"
test "$(git -C "$trusted" rev-parse HEAD)" = "$head"
test "$(git -C "$trusted" rev-parse 'HEAD^{tree}')" = "$tree"
test "$(sha256sum "$trusted/package-lock.json" | cut -d ' ' -f1)" = "$lock"

build_user=tanik_pr_build
sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$build_user"
scratch=$(mktemp -d "$runner_temp/tanik-google-isolated.XXXXXXXX")
isolated_source="$scratch/tanik-mobile-qa-$head"
output="$scratch/tanik-google-dev-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
mv -- "$source_dir" "$isolated_source"
mkdir -m 700 "$scratch/home" "$scratch/tmp" "$output"
chmod 711 "$scratch"
sudo chown "$build_user:$build_user" "$scratch/home" "$scratch/tmp" "$output"
sudo chown -R "$build_user:$build_user" "$isolated_source"
for path in "$runner_temp" "$(dirname "$trusted")" "$trusted" "$trusted_git" "$scratch" \
  "$trusted/scripts/native" "$trusted/scripts/native/google-dev-transport.py" \
  "$trusted/scripts/native/verify-google-dev-apk.py" "$trusted/.github/workflows/mobile-qa-build.yml" \
  "${GITHUB_OUTPUT:?}" "$ANDROID_HOME" "$JAVA_HOME"; do
  sudo -u "$build_user" test ! -w "$path"
done
sudo -u "$build_user" test -x "$runner_temp"
sudo -u "$build_user" test -r "$trusted/scripts/native/build-google-dev-apk.sh"
bash "$trusted/scripts/native/build-google-dev-apk.sh" --check-paths "$isolated_source" "$output" "$scratch"

cleanup_build() { sudo pkill -KILL -u "$build_user" 2>/dev/null || true; }
trap cleanup_build EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
status=0
# Neither child stream is interpreted as GitHub Actions workflow commands.
# Open the capture as the trusted parent before changing the child UID.
{
  sudo -u "$build_user" env -i \
    PATH="$PATH" HOME="$scratch/home" TMPDIR="$scratch/tmp" USER="$build_user" LOGNAME="$build_user" \
    CI=true JAVA_HOME="$JAVA_HOME" ANDROID_HOME="$ANDROID_HOME" ANDROID_SDK_ROOT="$ANDROID_HOME" \
    RUNNER_TEMP="$scratch" GITHUB_WORKSPACE="$trusted" \
    EXPO_OWNER="${EXPO_OWNER:-}" EXPO_SLUG="${EXPO_SLUG:-}" EAS_PROJECT_ID="${EAS_PROJECT_ID:-}" \
    bash "$trusted/scripts/native/build-google-dev-apk.sh" "$isolated_source" "$head" "$tree" "$lock" "$output"
} </dev/null >"$scratch/build.log" 2>&1 || status=$?

cleanup_build
remaining=0
sudo pgrep -u "$build_user" >/dev/null || remaining=$?
if (( remaining != 1 || status != 0 )); then
  echo 'Isolated build did not finish cleanly. No artifact admitted.' >&2
  exit 1
fi

# The runner retained the parent directory. Reclaim only known roots, then
# specific regular files. Never recursively chown an untrusted result tree.
for root in "$isolated_source" "$output"; do
  [[ ! -L "$root" && -d "$root" ]]
  sudo chown -h -- "$runner_uid:$runner_gid" "$root"
  chmod 700 -- "$root"
done
bash "$trusted/scripts/native/run-isolated-google-release-attestation.sh" --verify-isolated-source \
  "$trusted_git" "$isolated_source" "$head" "$tree" "$lock"
for name in Tanik-debug.apk build-info.json debug-dependencies.log release-dependencies.log; do
  entry="$output/$name"
  [[ -f "$entry" && ! -L "$entry" ]]
  test "$(stat -c '%U:%h' "$entry")" = "$build_user:1"
  sudo chown -h -- "$runner_uid:$runner_gid" "$entry"
  chmod 600 -- "$entry"
done
python3 -I "$trusted/scripts/native/verify-google-dev-apk.py" \
  --apk "$output/Tanik-debug.apk" --sdk "$ANDROID_HOME" \
  --debug-graph "$output/debug-dependencies.log" --release-graph "$output/release-dependencies.log" \
  --source "$trusted" --head "$head" --tree "$tree" --lock "$lock" \
  --output "$scratch/reviewed.json"
cmp "$scratch/reviewed.json" "$output/build-info.json"
printf 'directory=%s\napk_sha256=%s\n' "$output" "$(sha256sum "$output/Tanik-debug.apk" | cut -d ' ' -f1)" >> "$GITHUB_OUTPUT"
