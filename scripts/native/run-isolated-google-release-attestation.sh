#!/usr/bin/env bash
# Trusted-main, no-secret measurement on a fresh runner. Build UID cannot write the receipt.
set -euo pipefail

verify_isolated_source() {
  local trusted_git=$1 isolated_source=$2 head=$3 tree=$4 lock=$5
  local actual_head actual_tree actual_lock status
  # Use runner-owned Git metadata, never the build UID's mutable .git/config.
  test -d "$isolated_source" && test ! -L "$isolated_source"
  test "$(realpath -e "$isolated_source")" = "$isolated_source"
  actual_head=$(git --git-dir="$trusted_git" --work-tree="$isolated_source" rev-parse HEAD) || return 1
  actual_tree=$(git --git-dir="$trusted_git" --work-tree="$isolated_source" rev-parse HEAD^{tree}) || return 1
  actual_lock=$(sha256sum "$isolated_source/package-lock.json" | cut -d ' ' -f1) || return 1
  status=$(git --git-dir="$trusted_git" --work-tree="$isolated_source" status --porcelain=v1 --untracked-files=no) || return 1
  test "$actual_head" = "$head" && test "$actual_tree" = "$tree" && test "$actual_lock" = "$lock" && test -z "$status"
}

if [[ ${1:-} == --verify-isolated-source ]]; then
  verify_isolated_source "${2:?trusted git dir}" "${3:?isolated source}" "${4:?head}" "${5:?tree}" "${6:?lock}"
  exit
fi

if [[ ${1:-} == --child ]]; then
  source_dir=${2:?source}; head=${3:?head}; tree=${4:?tree}; lock=${5:?lock}
  test "$(git -C "$source_dir" rev-parse HEAD)" = "$head"
  test "$(git -C "$source_dir" rev-parse HEAD^{tree})" = "$tree"
  test "$(sha256sum "$source_dir/package-lock.json" | cut -d ' ' -f1)" = "$lock"
  test -z "$(git -C "$source_dir" status --porcelain=v1 --untracked-files=all)"
  cd "$source_dir"
  npm_cache=$(mktemp -d "$RUNNER_TEMP/tanik-release-npm.XXXXXXXX")
  chmod 700 "$npm_cache"
  : > "$npm_cache/user.npmrc"; : > "$npm_cache/global.npmrc"
  npm ci --ignore-scripts --no-audit --no-fund --cache "$npm_cache" \
    --registry=https://registry.npmjs.org --userconfig="$npm_cache/user.npmrc" \
    --globalconfig="$npm_cache/global.npmrc" 1>&2
  npx expo install --check 1>&2
  export TANIK_BACKUP_GOOGLE_NATIVE=1
  export TANIK_GOOGLE_ANDROID_CLIENT_ID=335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com
  export TANIK_GOOGLE_IOS_CLIENT_ID=335172208695-k93ac85nov4ba97pvkkb9c54b7tjf3i8.apps.googleusercontent.com
  export TANIK_GOOGLE_WEB_CLIENT_ID=335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com
  export TANIK_EXPO_GO_PREVIEW=0 EXPO_NO_DOTENV=1 EXPO_NO_TELEMETRY=1
  npx expo prebuild --platform android --clean --no-install 1>&2
  test "$(git rev-parse HEAD)" = "$head"
  test "$(git rev-parse HEAD^{tree})" = "$tree"
  test "$(sha256sum package-lock.json | cut -d ' ' -f1)" = "$lock"
  test -z "$(git status --porcelain=v1 --untracked-files=no)"
  grep -Fqx 'distributionUrl=https\://services.gradle.org/distributions/gradle-9.4.1-bin.zip' android/gradle/wrapper/gradle-wrapper.properties
  test "$(sha256sum android/gradle/wrapper/gradle-wrapper.jar | cut -d ' ' -f1)" = b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13
  properties=android/gradle/wrapper/gradle-wrapper.properties
  zip_sha=2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb
  if grep -q '^distributionSha256Sum=' "$properties"; then
    grep -Fxq "distributionSha256Sum=$zip_sha" "$properties"
  else
    printf '\ndistributionSha256Sum=%s\n' "$zip_sha" >> "$properties"
  fi
  cd android
  # Only this invocation writes stdout. The trusted parent redirects it to a runner-owned file.
  ./gradlew :app:dependencies --configuration releaseRuntimeClasspath --no-daemon --console=plain
  exit
fi

source_dir=$(realpath -e "${1:?source}")
head=${2:?head}; tree=${3:?tree}; lock=${4:?lock}; artifact=${5:?candidate digest}
trusted=$(realpath -e "${GITHUB_WORKSPACE:?trusted checkout}")
trusted_git=$(realpath -e "$(git -C "$trusted" rev-parse --absolute-git-dir)")
runner_uid=$(id -u); runner_gid=$(id -g)
test "$(stat -c '%u:%g' "$trusted")" = "$runner_uid:$runner_gid"
test "$(stat -c '%u:%g' "$trusted_git")" = "$runner_uid:$runner_gid"
runner_temp=$(realpath -e "${RUNNER_TEMP:?runner temp}")
[[ "$source_dir" == "$runner_temp"/tanik-mobile-qa-* ]]
[[ "$source_dir" != "$trusted" ]]
[[ $(git -C "$trusted" rev-parse HEAD) == "$GITHUB_SHA" ]]
[[ $head =~ ^[a-f0-9]{40}$ && $tree =~ ^[a-f0-9]{40}$ && $lock =~ ^[a-f0-9]{64}$ && $artifact =~ ^[a-f0-9]{64}$ ]]
test "$head" = "$GITHUB_SHA" # A PR-controlled Gradle tree cannot issue protected signing evidence.
test "$(git -C "$source_dir" rev-parse HEAD)" = "$head"
test "$(git -C "$source_dir" rev-parse HEAD^{tree})" = "$tree"
test "$(sha256sum "$source_dir/package-lock.json" | cut -d ' ' -f1)" = "$lock"

build_user=tanik_release_attest
sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$build_user"
scratch=$(mktemp -d "$runner_temp/tanik-release-isolated.XXXXXXXX")
isolated_source="$scratch/tanik-mobile-qa-$head"
mv -- "$source_dir" "$isolated_source"
mkdir -m 700 "$scratch/home" "$scratch/tmp"
chmod 711 "$scratch" # Runner owns this parent; the build UID cannot replace its source path.
sudo chown "$build_user:$build_user" "$scratch/home" "$scratch/tmp"
sudo chown -R "$build_user:$build_user" "$isolated_source"
sudo -u "$build_user" test ! -w "$trusted"
sudo -u "$build_user" test ! -w "$trusted_git"
sudo -u "$build_user" test ! -w "$trusted/scripts/native/release-graph-attestation.py"
sudo -u "$build_user" test -r "$trusted/scripts/native/run-isolated-google-release-attestation.sh"
sudo -u "$build_user" test ! -w "$GITHUB_OUTPUT"
graph=$(mktemp "$runner_temp/tanik-release-graph.XXXXXXXX")
chmod 600 "$graph"
cleanup_measurement() {
  sudo pkill -KILL -u "$build_user" 2>/dev/null || true
  rm -f -- "$graph"
}
trap cleanup_measurement EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
status=0
sudo -u "$build_user" env -i \
  PATH="$PATH" HOME="$scratch/home" TMPDIR="$scratch/tmp" USER="$build_user" LOGNAME="$build_user" \
  CI=true JAVA_HOME="$JAVA_HOME" ANDROID_HOME="$ANDROID_HOME" ANDROID_SDK_ROOT="$ANDROID_HOME" \
  RUNNER_TEMP="$scratch/tmp" EXPO_OWNER="${EXPO_OWNER:-}" EXPO_SLUG="${EXPO_SLUG:-}" \
  EAS_PROJECT_ID="${EAS_PROJECT_ID:-}" \
  bash "$trusted/scripts/native/run-isolated-google-release-attestation.sh" --child \
    "$isolated_source" "$head" "$tree" "$lock" > "$graph" || status=$?
sudo pkill -KILL -u "$build_user" 2>/dev/null || true
remaining=0
sudo pgrep -u "$build_user" >/dev/null || remaining=$?
if (( remaining != 1 )); then
  echo 'Isolated Release measurement did not stop.' >&2
  exit 1
fi
if (( status != 0 )); then
  echo 'Independent Release graph measurement failed.' >&2
  exit "$status"
fi
# Only the isolated checkout root changes owner. Its runner-owned parent cannot
# be replaced by the build UID; unreadable or mutated children fail verification.
test ! -L "$isolated_source"
sudo chown -h -- "$runner_uid:$runner_gid" "$isolated_source"
chmod 700 -- "$isolated_source"
test "$(stat -c '%u:%g' "$isolated_source")" = "$runner_uid:$runner_gid"
verify_isolated_source "$trusted_git" "$isolated_source" "$head" "$tree" "$lock"
python3 "$trusted/scripts/native/release-graph-attestation.py" create \
  --graph "$graph" --output "$GITHUB_OUTPUT" --head "$head" --tree "$tree" --lock "$lock" \
  --artifact "$artifact" --orchestration "$GITHUB_SHA" --run "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" \
  --toolchain node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1 \
  --context google-backup-dev:android:build:main:ephemeral
