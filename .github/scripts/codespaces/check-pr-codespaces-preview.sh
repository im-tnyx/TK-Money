#!/usr/bin/env bash
# Trusted main-only probe. Output is a routing hint, never an authorization.
set -euo pipefail
readonly expected_sha="${1:-}"
# Forwarded by the trusted runner after API and platform admission. This is
# a consistency check on the stream, never standalone proof of ownership.
readonly repository="${2:-}"
[[ $# == 4 && ( "$repository" == im-tnyx/TK-Money || "$repository" == im-tnyx/tnik ) &&
   "${3:-}" == 1475367706 && "${4:-}" == 271889561 ]] || exit 1
readonly expected_remote="https://github.com/$repository"
readonly root="/var/lib/tk-money-preview/checkout"
[[ "$expected_sha" =~ ^[0-9a-f]{40}$ ]] || exit 1
cd "$root"
# Preserve any whitespace in the URL. Command substitution normally strips every trailing LF.
origin="$(git remote get-url origin && printf .)"
[[ "$origin" == *$'\n.' ]] || exit 1
origin="${origin%$'\n.'}"
origin="${origin%.git}"
case "$origin" in
  "$expected_remote"|"git@github.com:$repository"|"ssh://git@github.com/$repository") ;;
  *) echo 'Refusing preview: unexpected repository origin.' >&2; exit 1 ;;
esac
if ! worktree="$(git status --porcelain=v1 --untracked-files=normal)"; then
  echo 'Refusing preview: unable to verify worktree status.' >&2
  exit 1
fi
[[ -z "$worktree" ]] || {
  echo 'Refusing preview: Codespace has unsaved work.' >&2
  exit 1
}
current_sha="$(git rev-parse --verify 'HEAD^{commit}' 2>/dev/null || true)"
if [[ -z "$current_sha" ]]; then
  echo 'REFRESH_REQUIRED'
  exit 0
fi
if [[ "$current_sha" == "$expected_sha" ]]; then
  echo 'EXACT_SHA'
else
  echo 'REFRESH_REQUIRED'
fi
