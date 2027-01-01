#!/usr/bin/env bash
# Trusted-main, no-secret measurement on a fresh runner. Build UID cannot write the receipt.
set -euo pipefail

verify_isolated_source() (
  local trusted_git=$1 isolated_source=$2 head=$3 tree=$4 lock=$5
  local check actual_head actual_tree actual_lock canonical mode
  local -a repo=(git --git-dir="$trusted_git" --work-tree="$isolated_source")
  # Only the checkout root is handed back. Never trust the worker's .git/config.
  [[ -d "$trusted_git" && ! -L "$trusted_git" && -O "$trusted_git" && -G "$trusted_git" ]] || return 1
  [[ -d "$isolated_source" && ! -L "$isolated_source" && -O "$isolated_source" && -G "$isolated_source" ]] || return 1
  [[ -f "$isolated_source/package-lock.json" && ! -L "$isolated_source/package-lock.json" ]] || return 1

  # Start without cached file stats and keep the orchestration index untouched.
  check=$(mktemp -d) || return 1
  trap 'rm -f -- "$check/index" "$check/index.lock" "$check/log"; rmdir -- "$check"' EXIT
  export GIT_INDEX_FILE="$check/index" GIT_OPTIONAL_LOCKS=1
  {
    canonical=$(realpath -e -- "$isolated_source") || return 1
    mode=$(stat -c %a -- "$isolated_source") || return 1
    [[ "$canonical" == "$isolated_source" && "$mode" == 700 ]] || return 1
    actual_head=$("${repo[@]}" rev-parse HEAD) || return 1
    actual_tree=$("${repo[@]}" rev-parse 'HEAD^{tree}') || return 1
    actual_lock=$(sha256sum < "$isolated_source/package-lock.json") || return 1
    [[ "$actual_head" == "$head" && "$actual_tree" == "$tree" && "$actual_lock" == "$lock  -" ]] || return 1
    "${repo[@]}" read-tree "$tree" || return 1
    # Git can exit zero while reporting an unreadable tracked path on stderr.
    "${repo[@]}" status --porcelain=v1 --untracked-files=no || return 1
    "${repo[@]}" diff-index --quiet HEAD -- || return 1
  } > "$check/log" 2>&1 || return 1
  [[ -f "$check/log" && ! -s "$check/log" ]]
)

if [[ ${1:-} == --verify-isolated-source ]]; then
  verify_isolated_source "${2:?trusted git dir}" "${3:?isolated source}" "${4:?head}" "${5:?tree}" "${6:?lock}"
  exit
fi

if [[ ${1:-} == --child ]]; then
  source_dir=${2:?source}; head=${3:?head}; tree=${4:?tree}; lock=${5:?lock}
  test "$(git -C "$source_dir" rev-parse HEAD)" = "$head"
  test "$(git -C "$source_dir" rev-parse 'HEAD^{tree}')" = "$tree"
  test "$(sha256sum "$source_dir/package-lock.json" | cut -d ' ' -f1)" = "$lock"
  test -z "$(git -C "$source_dir" status --porcelain=v1 --untracked-files=all)"
  cd "$source_dir"
  # shellcheck source=scripts/native/prepare-google-dev-source.sh
  source "$(dirname -- "$0")/prepare-google-dev-source.sh" 1>&2
  test "$(git rev-parse HEAD)" = "$head"
  test "$(git rev-parse 'HEAD^{tree}')" = "$tree"
  test "$(sha256sum package-lock.json | cut -d ' ' -f1)" = "$lock"
  cd android
  # Only this invocation writes stdout. The trusted parent redirects it to a runner-owned file.
  ./gradlew --max-workers=3 :app:dependencies --configuration releaseRuntimeClasspath --no-daemon --console=plain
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
[[ "${source_dir%/*}" == "$runner_temp" && "${source_dir##*/}" =~ ^tanik-mobile-qa-[a-zA-Z0-9]+$ ]]
[[ "$source_dir" != "$trusted" ]]
[[ $(git -C "$trusted" rev-parse HEAD) == "$GITHUB_SHA" ]]
[[ $head =~ ^[a-f0-9]{40}$ && $tree =~ ^[a-f0-9]{40}$ && $lock =~ ^[a-f0-9]{64}$ && $artifact =~ ^[a-f0-9]{64}$ ]]
test "$head" = "$GITHUB_SHA" # A PR-controlled Gradle tree cannot issue protected signing evidence.
test "$(git -C "$source_dir" rev-parse HEAD)" = "$head"
test "$(git -C "$source_dir" rev-parse 'HEAD^{tree}')" = "$tree"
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
# Open the capture as the trusted parent before changing the child UID.
{
  sudo -u "$build_user" env -i \
    PATH="$PATH" HOME="$scratch/home" TMPDIR="$scratch/tmp" USER="$build_user" LOGNAME="$build_user" \
    CI=true JAVA_HOME="$JAVA_HOME" ANDROID_HOME="$ANDROID_HOME" ANDROID_SDK_ROOT="$ANDROID_HOME" \
    RUNNER_TEMP="$scratch/tmp" EXPO_OWNER="${EXPO_OWNER:-}" EXPO_SLUG="${EXPO_SLUG:-}" \
    EAS_PROJECT_ID="${EAS_PROJECT_ID:-}" \
    bash "$trusted/scripts/native/run-isolated-google-release-attestation.sh" --child \
      "$isolated_source" "$head" "$tree" "$lock"
} </dev/null > "$graph" 2>/dev/null || status=$?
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
test "$(stat -c '%s' "$graph")" -le 33554432
python3 -I "$trusted/scripts/native/release-graph-attestation.py" create \
  --graph "$graph" --output "$GITHUB_OUTPUT" --head "$head" --tree "$tree" --lock "$lock" \
  --artifact "$artifact" --orchestration "$GITHUB_SHA" --run "$GITHUB_RUN_ID" --attempt "$GITHUB_RUN_ATTEMPT" \
  --toolchain node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1 \
  --context google-backup-dev:android:build:main:ephemeral
