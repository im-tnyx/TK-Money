#!/usr/bin/env bash
# Disposable trusted checkout only; no publication credentials.
set -euo pipefail
umask 077
[[ "${RUNNER_ENVIRONMENT:-}" == github-hosted ]]
[[ -n "${RUNNER_TEMP:-}" && -d "$RUNNER_TEMP" && -O "$RUNNER_TEMP" && ! -L "$RUNNER_TEMP" ]]
[[ -z "${EXPO_TOKEN:-}" && -z "${GH_TOKEN:-}" && -z "${CODESPACES_TOKEN:-}" ]]
root="$(cd "$(dirname "$0")/../../.." && pwd -P)"
cli_root="$(mktemp -d "$RUNNER_TEMP/tk-eas-cli.XXXXXXXX")"
cli_cache="$(mktemp -d "$RUNNER_TEMP/tk-eas-cli-cache.XXXXXXXX")"
app_cache="$(mktemp -d "$RUNNER_TEMP/tk-eas-app-cache.XXXXXXXX")"
cp "$root/.github/preview-eas-cli/package.json" "$root/.github/preview-eas-cli/package-lock.json" "$cli_root/"
node "$root/.github/scripts/eas/verify-eas-cli-lock.mjs" "$cli_root"
export NPM_CONFIG_CACHE="$cli_cache"
test "$(npm config get cache --prefix "$cli_root")" = "$cli_cache"
npm ci --prefix "$cli_root" --ignore-scripts --no-audit --no-fund --cache "$cli_cache" --registry=https://registry.npmjs.org
(
  cd "$cli_root"
  test "$(npm config get cache)" = "$cli_cache"
  npm audit signatures --cache "$cli_cache" --registry=https://registry.npmjs.org
)
node -e 'if (require(process.argv[1]).version !== "27.4.1") process.exit(1)' "$cli_root/node_modules/eas-cli/package.json"
"$cli_root/node_modules/.bin/eas" --version
printf 'cli_root=%s\napp_cache=%s\n' "$cli_root" "$app_cache" >> "${GITHUB_OUTPUT:?}"
echo 'EAS_CLI_SIGNATURES_PASS: locked isolated CLI verified before credential use.'
