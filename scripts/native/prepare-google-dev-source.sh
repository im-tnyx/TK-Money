#!/usr/bin/env bash
# Shared by the two fresh, credential-free manual development jobs.
set -euo pipefail
umask 077
trusted=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
test "$(node -v)" = v24.22.3
test "$(npm -v)" = 11.19.1
[[ ! -e android && ! -e ios && ! -L android && ! -L ios ]]
test -z "$(git status --porcelain=v1 --untracked-files=all)"
cache=$(mktemp -d "${TMPDIR:-${RUNNER_TEMP:?}}/tanik-google-npm.XXXXXXXX")
: > "$cache/user.npmrc"
: > "$cache/global.npmrc"
npm ci --ignore-scripts --no-audit --no-fund --cache "$cache" \
  --registry=https://registry.npmjs.org --userconfig="$cache/user.npmrc" --globalconfig="$cache/global.npmrc"
test -z "$(git status --porcelain=v1 --untracked-files=all)"
export TANIK_BACKUP_GOOGLE_NATIVE=1
export TANIK_GOOGLE_ANDROID_CLIENT_ID=335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com
export TANIK_GOOGLE_IOS_CLIENT_ID=335172208695-k93ac85nov4ba97pvkkb9c54b7tjf3i8.apps.googleusercontent.com
export TANIK_GOOGLE_WEB_CLIENT_ID=335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com
export TANIK_EXPO_GO_PREVIEW=0
export EXPO_NO_DOTENV=1
export EXPO_NO_TELEMETRY=1
node "$trusted/prepare-google-dev-native.mjs"
test -z "$(git status --porcelain=v1 --untracked-files=no)"
