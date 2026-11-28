#!/usr/bin/env bash
# Guard source/workflow integrity — trusted-base execution only.
# Usage: check_guard_integrity.sh <base-sha> <head-sha>
# Exit 0 clean, 1 protected change, 2 technical or invalid input.
# GitHub records owner exceptions on individual PR merges.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "check_guard_integrity: usage: $0 <base-sha> <head-sha>" >&2
  exit 2
fi
base_sha="$1"
head_sha="$2"
if [[ ! "$base_sha" =~ ^[0-9a-f]{40}$ ]] ||
   [[ ! "$head_sha" =~ ^[0-9a-f]{40}$ ]]; then
  echo "check_guard_integrity: invalid SHA." >&2
  exit 2
fi
for sha in "$base_sha" "$head_sha"; do
  if ! git cat-file -e "$sha^{commit}" 2>/dev/null; then
    echo "check_guard_integrity: missing commit $sha." >&2
    exit 2
  fi
done
if ! git merge-base --is-ancestor "$base_sha" "$head_sha"; then
  echo "check_guard_integrity: base is not an ancestor of head." >&2
  exit 2
fi

changed_file="$(mktemp)"
trap 'rm -f "$changed_file"' EXIT
# NUL separation safely handles special filenames. --no-renames ensures
# renaming or deleting a protected file is still identified as a change.
if ! git diff --no-renames --name-only -z "$base_sha" "$head_sha" > "$changed_file"; then
  echo "check_guard_integrity: failed to inspect PR diff." >&2
  exit 2
fi

protected_count=0
while IFS= read -r -d '' path; do
  # Attributes can change checked-out scripts even when their blobs stay the same.
  case "$path" in
    AGENTS.md|.gitattributes|scripts/.gitattributes|\
    .github/workflows/*|.github/PULL_REQUEST_TEMPLATE.md|docs/commit-attribution-guard.md|\
    scripts/check_commit_attribution.sh|scripts/check_commit_attribution_test.sh|\
    scripts/check_attribution_base_freshness.sh|scripts/check_guard_integrity.sh|scripts/check_guard_integrity_test.sh)
      protected_count=$((protected_count + 1))
      printf 'PROTECTED GUARD CHANGE: %q\n' "$path"
      ;;
  esac
done < "$changed_file"

if [ "$protected_count" -eq 0 ]; then
  echo "check_guard_integrity: no protected guard changes."
  exit 0
fi

echo "check_guard_integrity: $protected_count protected change(s) at $head_sha require owner review and an integrity-only ruleset bypass on the PR merge." >&2
exit 1
