#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?}" "${GITHUB_REPOSITORY:?}" "${TARGET_PR:?}" "${PR_SHA:?}" "${PR_BASE_SHA:?}"
[[ "$GITHUB_REPOSITORY" == 'im-tnyx/TK-Money' || "$GITHUB_REPOSITORY" == 'im-tnyx/tnik' ]]
[[ "$GITHUB_REPOSITORY_ID" == '1475367706' && "$GITHUB_REPOSITORY_OWNER_ID" == '271889561' ]]
[[ "$TARGET_PR" =~ ^[1-9][0-9]*$ ]]
gh api --hostname github.com "repos/${GITHUB_REPOSITORY}/pulls/${TARGET_PR}" \
  > "$RUNNER_TEMP/preview-pr-after-paths.json"
jq -e --arg repository "$GITHUB_REPOSITORY" --argjson number "$TARGET_PR" '
  .number == $number and
  .user.id == 271889561 and
  .head.repo.id == 1475367706 and
  .base.repo.id == 1475367706 and
  .head.repo.owner.id == 271889561 and .base.repo.owner.id == 271889561 and
  .head.repo.full_name == $repository and .base.repo.full_name == $repository
' "$RUNNER_TEMP/preview-pr-after-paths.json" >/dev/null
node .github/scripts/codespaces/verify-pr-preview-pr-snapshot.mjs \
  "$RUNNER_TEMP/preview-pr.json" \
  "$RUNNER_TEMP/immutable-pr-compare.json" \
  "$RUNNER_TEMP/preview-pr-after-paths.json" \
  "$PR_SHA" "$PR_BASE_SHA" \
  > "$RUNNER_TEMP/preview-pr-changed-paths.txt"
count=0
rejected=0
while IFS= read -r path; do
  [[ -z "$path" ]] && continue
  count=$((count + 1))
  case "$path" in
    src/*|assets/*|tests/*|docs/*|.ai/*|README.md|DESIGN.md|CHANGELOG.md)
      ;;
    *)
      echo "::error::Unsafe or native/tooling-affecting preview path: $path"
      rejected=1
      ;;
  esac
done < "$RUNNER_TEMP/preview-pr-changed-paths.txt"
if [[ "$count" -eq 0 || "$rejected" -ne 0 ]]; then
  echo "::error::PR preview permits only app UI, tests and documentation; review native/tooling changes separately."
  exit 1
fi
