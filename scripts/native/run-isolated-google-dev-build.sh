#!/usr/bin/env bash
# Trusted-main launcher: selected build code has a separate UID and no access to
# modify orchestration, encryption, or Actions upload controls.
set -euo pipefail

source_dir=${1:?selected source}
head=${2:?source HEAD}
tree=${3:?source tree}
lock=${4:?lock digest}
trusted=$(realpath -e "${GITHUB_WORKSPACE:?trusted checkout}")
source_dir=$(realpath -e "$source_dir")
runner_temp=$(realpath -e "${RUNNER_TEMP:?runner temp}")
[[ "$source_dir" == "$runner_temp"/tanik-mobile-qa-* ]]
[[ "$trusted" != "$source_dir" ]]
[[ $(git -C "$trusted" rev-parse HEAD) == "$GITHUB_SHA" ]]

build_user=tanik_pr_build
sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$build_user"
scratch=$(mktemp -d "$runner_temp/tanik-google-isolated.XXXXXXXX")
isolated_source="$scratch/tanik-mobile-qa-$head"
mv -- "$source_dir" "$isolated_source"
source_dir=$isolated_source
output="$scratch/tanik-google-dev-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
mkdir -m 700 "$scratch/home" "$scratch/tmp"
runner_uid=$(id -u)
runner_gid=$(id -g)

# The untrusted process must not retain write access to the trusted checkout.
# It receives only its source, disposable scratch, public configuration and
# already-installed read-only toolchains. No Actions token or signing secret.
sudo chown -R root:root "$trusted"
sudo chmod -R a-w "$trusted"
sudo chown -R "$build_user:$build_user" "$source_dir" "$scratch"
sudo -u "$build_user" test -x "$runner_temp"
sudo -u "$build_user" test -x "$(dirname "$trusted")"
sudo -u "$build_user" test ! -w "$(dirname "$trusted")"
sudo -u "$build_user" test ! -w "$trusted/scripts/native/google-dev-transport.py"
sudo -u "$build_user" test ! -w "$trusted/scripts/native/verify-google-dev-apk.py"
sudo -u "$build_user" test ! -w "$trusted/.github/workflows/mobile-qa-build.yml"
bash "$trusted/scripts/native/build-google-dev-apk.sh" --check-paths "$source_dir" "$output" "$scratch"

status=0
sudo -u "$build_user" env -i \
  PATH="$PATH" HOME="$scratch/home" TMPDIR="$scratch/tmp" USER="$build_user" LOGNAME="$build_user" \
  CI=true JAVA_HOME="$JAVA_HOME" ANDROID_HOME="$ANDROID_HOME" ANDROID_SDK_ROOT="$ANDROID_HOME" \
  RUNNER_TEMP="$scratch" GITHUB_WORKSPACE="$trusted" \
  EXPO_OWNER="${EXPO_OWNER:-}" EXPO_SLUG="${EXPO_SLUG:-}" EAS_PROJECT_ID="${EAS_PROJECT_ID:-}" \
  bash "$trusted/scripts/native/build-google-dev-apk.sh" "$source_dir" "$head" "$tree" "$lock" "$output" || status=$?

# Kill all remaining build-owned processes before the trusted identity can read
# build output. This also closes any inherited file descriptors to that output.
sudo pkill -KILL -u "$build_user" 2>/dev/null || true
if (( status != 0 )); then
  echo 'Isolated build failed; refusing artifact encryption.' >&2
  exit "$status"
fi
sudo chown -R "$runner_uid:$runner_gid" "$scratch"
test -f "$output/Tanik-debug.apk"
printf 'directory=%s\napk_sha256=%s\n' "$output" "$(sha256sum "$output/Tanik-debug.apk" | cut -d ' ' -f1)" >> "$GITHUB_OUTPUT"
