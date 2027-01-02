#!/usr/bin/env bash
# Trusted script sent over SSH from the default-branch Actions checkout.
# This file is never loaded from a feature PR by the Actions runner.
set -euo pipefail
umask 002

readonly project_root="/var/lib/tk-money-preview/checkout"
# Forwarded by the trusted runner after API and platform admission. This is
# a consistency check on the stream, never standalone proof of ownership.
readonly repository="${8:-}"
[[ $# == 10 && ( "$repository" == im-tnyx/TK-Money || "$repository" == im-tnyx/tnik ) &&
   "${9:-}" == 1475367706 && "${10:-}" == 271889561 ]] || exit 1
readonly expected_remote="https://github.com/$repository"
readonly target_sha="${1:-}"
readonly pr_number="${2:-}"
readonly bundle_path="${3:-}"
readonly expected_bundle_sha256="${4:-}"
readonly mode="${5:-}"
readonly base_sha="${6:-}"
readonly merge_base="${7:-}"

if [[ ! "$target_sha" =~ ^[0-9a-f]{40}$ || ! "$pr_number" =~ ^[1-9][0-9]*$ ||
      ! "$expected_bundle_sha256" =~ ^[0-9a-f]{64}$ ||
      ! "$base_sha" =~ ^[0-9a-f]{40}$ || ! "$merge_base" =~ ^[0-9a-f]{40}$ ||
      ( -n "$mode" && "$mode" != '--manual' && "$mode" != '--manual-supervised' ) ]]; then
  echo "Refusing preview: exact SHA, numeric PR and trusted SHA-256 are required." >&2
  exit 1
fi

if [[ ! -d "$project_root/.git" && ! -f "$project_root/.git" ]]; then
  echo "Refusing preview: expected managed Codespace checkout is missing." >&2
  exit 1
fi

cd "$project_root"
# Preserve any whitespace in the URL. Command substitution normally strips every trailing LF.
actual_remote="$(git remote get-url origin && printf .)"
[[ "$actual_remote" == *$'\n.' ]] || exit 1
actual_remote="${actual_remote%$'\n.'}"
actual_remote="${actual_remote%.git}"
if [[ "$actual_remote" != "$expected_remote" &&
      "$actual_remote" != "git@github.com:$repository" &&
      "$actual_remote" != "ssh://git@github.com/$repository" ]]; then
  echo "Refusing preview: origin is not the admitted repository." >&2
  exit 1
fi

if ! worktree="$(git status --porcelain=v1 --untracked-files=normal)"; then
  echo 'Refusing preview: unable to verify worktree status.' >&2
  exit 1
fi
if [[ -n "$worktree" ]]; then
  echo "Refusing preview: Codespace has unsaved work. Commit/push or save it safely first." >&2
  exit 1
fi

# Trusted source runs inside the Codespace, but this validator needs no GitHub token.
# Keep each failure gate explicit and do not log the bundle contents or digest.
validate_preview_bundle() {
  local path="$1" target="$2" expected="$3"
  local dir="${path%/*}" current_uid dir_mode dir_owner file_mode file_owner size actual_hash
  current_uid="$(id -u)"

  if [[ ! "$path" =~ ^/tmp/tk-money-preview-${target}-[1-9][0-9]*/source\.bundle$ ||
        ! -d "$dir" || -L "$dir" || ! -f "$path" || -L "$path" ]]; then
    echo "Refusing preview: unexpected or non-regular bundle path." >&2
    return 1
  fi
  dir_mode="$(stat -c '%a' -- "$dir")"
  dir_owner="$(stat -c '%u' -- "$dir")"
  if [[ "$dir_mode" != "700" || "$dir_owner" != "$current_uid" ]]; then
    echo "Refusing preview: private bundle directory mode or owner invalid." >&2
    return 1
  fi
  size="$(stat -c '%s' -- "$path")"
  file_mode="$(stat -c '%a' -- "$path")"
  file_owner="$(stat -c '%u' -- "$path")"
  if (( size < 1 || size > 134217728 )); then
    echo "Refusing preview: bundle size outside 1..134217728 bytes." >&2
    return 1
  fi
  if [[ "$file_mode" != "600" ]]; then
    echo "Refusing preview: bundle must have mode 600." >&2
    return 1
  fi
  if [[ "$file_owner" != "$current_uid" ]]; then
    echo "Refusing preview: bundle owner does not match import user." >&2
    return 1
  fi
  actual_hash="$(sha256sum -- "$path")"
  actual_hash="${actual_hash%% *}"
  if [[ "$actual_hash" != "$expected" ]]; then
    echo "Refusing preview: bundle SHA-256 mismatch." >&2
    return 1
  fi
}

# Validate the private path and permissions before registering any cleanup.
validate_preview_bundle "$bundle_path" "$target_sha" "$expected_bundle_sha256"
readonly bundle_dir="${bundle_path%/*}"
trap 'rm -f -- "$bundle_path"; rmdir -- "$bundle_dir" 2>/dev/null || true' EXIT
before_sha="$(git rev-parse --verify 'HEAD^{commit}' 2>/dev/null || true)"
echo "Importing selected PR #${pr_number} immutable commit ${target_sha} from trusted runner."
git bundle verify "$bundle_path" >/dev/null
git fetch --no-tags --no-recurse-submodules "$bundle_path" "refs/tk-preview/base"
test "$(git rev-parse FETCH_HEAD^{commit})" = "$base_sha"
git fetch --no-tags --no-recurse-submodules "$bundle_path" "refs/tk-preview/selected"
fetched_sha="$(git rev-parse FETCH_HEAD^{commit})"
if [[ "$fetched_sha" != "$target_sha" ]]; then
  echo "Refusing preview: fetched commit did not match GitHub's accepted SHA." >&2
  exit 1
fi

# Validate the imported approved base and head again, before the starter
# can stop the healthy managed Metro or switch the checkout.
run_trusted_source_scope "$base_sha" "$target_sha" "$merge_base"

# A new managed checkout begins without HEAD. Materialize only the verified
# trusted base before the existing locked selected-SHA sync.
if [[ -z "$before_sha" ]]; then
  git -c core.hooksPath=/dev/null switch --detach "$base_sha" >/dev/null
  test "$(git rev-parse 'HEAD^{commit}')" = "$base_sha"
  test -z "$(git status --porcelain=v1 --untracked-files=normal)"
  before_sha="$base_sha"
fi

# Only the trusted streamed starter may mutate the checkout or managed Metro.
# It rechecks FETCH_HEAD, HEAD, worktree and listener under its startup lock.
run_trusted_metro_sync "$before_sha" "$target_sha" "$mode"
