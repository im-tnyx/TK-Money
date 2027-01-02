#!/usr/bin/env bash
# Stream from trusted main after the root-owned SSH entry is installed.
# This creates no worktree under /workspaces and never changes PR #47.
set -euo pipefail
umask 002

readonly root=/var/lib/tk-money-preview/checkout
readonly parent=/var/lib/tk-money-preview
readonly private_git=/home/node/.cache/tk-money-expo-preview/source.git
# Forwarded by the trusted runner after API and platform admission. This is
# a consistency check on the stream, never standalone proof of ownership.
readonly repository="${1:-}"
[[ $# == 3 && ( "$repository" == im-tnyx/TK-Money || "$repository" == im-tnyx/tnik ) &&
   "${2:-}" == 1475367706 && "${3:-}" == 271889561 ]] || exit 1
readonly remote="https://github.com/$repository"

[[ "$(id -un)" == node ]] || { echo 'PREVIEW_CHECKOUT_USER_DENIED' >&2; exit 1; }
getent passwd tkpreview >/dev/null || { echo 'PREVIEW_WORKER_MISSING' >&2; exit 1; }
[[ -d "$parent" && ! -L "$parent" && "$(stat -c '%u:%a' -- "$parent")" == '0:711' ]] || {
  echo 'PREVIEW_PARENT_DENIED' >&2; exit 1;
}
[[ -d "$root" && ! -L "$root" &&
   "$(stat -c '%u:%g:%a' -- "$root")" == "$(id -u):$(id -g tkpreview):3770" ]] || {
  echo 'PREVIEW_CHECKOUT_OWNER_DENIED' >&2; exit 1;
}

if [[ ! -e "$root/.git" && ! -L "$root/.git" && ! -e "$private_git" && ! -L "$private_git" ]]; then
  mkdir -p -m 700 -- "${private_git%/*}"
  git -c init.defaultBranch=main init --template= --separate-git-dir="$private_git" "$root" >/dev/null
  chmod 700 -- "$private_git"
  chmod 600 -- "$root/.git"
  git -C "$root" remote add origin "$remote"
  git -C "$root" config core.hooksPath /dev/null
fi

[[ -f "$root/.git" && ! -L "$root/.git" &&
   "$(stat -c '%u:%a' -- "$root/.git")" == "$(id -u):600" &&
   -d "$private_git" && ! -L "$private_git" &&
   "$(stat -c '%u:%a' -- "$private_git")" == "$(id -u):700" ]] || {
  echo 'PREVIEW_GIT_STATE_DENIED' >&2; exit 1;
}
# Expo writes project-local development metadata. Keep the checkout inode
# read-only for the worker and route only this ignored path to worker scratch.
readonly expo_scratch=/var/lib/tk-money-preview/runtime/expo-project
[[ "$(stat -c '%u:%a' -- "${expo_scratch%/*}")" == "$(id -u tkpreview):711" &&
   -d "$expo_scratch" && ! -L "$expo_scratch" &&
   "$(stat -c '%u:%a' -- "$expo_scratch")" == "$(id -u tkpreview):700" ]] || {
  echo 'PREVIEW_SCRATCH_DENIED' >&2; exit 1;
}
if [[ ! -e "$root/.expo" && ! -L "$root/.expo" ]]; then
  ln -s -- "$expo_scratch" "$root/.expo"
fi
[[ -L "$root/.expo" && "$(readlink -- "$root/.expo")" == "$expo_scratch" &&
   "$(stat -c '%u' -- "$root/.expo")" == "$(id -u)" ]] || {
  echo 'PREVIEW_EXPO_SCRATCH_DENIED' >&2; exit 1;
}
grep -Fxq .expo "$private_git/info/exclude" || printf '%s\n' .expo >> "$private_git/info/exclude"
[[ "$(git -C "$root" rev-parse --path-format=absolute --git-dir)" == "$private_git" &&
   "$(git -C "$root" remote get-url origin && printf .)" == "$remote"$'\n.' &&
   "$(git -C "$root" config --local core.hooksPath)" == /dev/null ]] || {
  echo 'PREVIEW_GIT_IDENTITY_DENIED' >&2; exit 1;
}
[[ -z "$(git -C "$root" status --porcelain=v1 --untracked-files=normal)" ]] || {
  echo 'PREVIEW_CHECKOUT_DIRTY' >&2; exit 1;
}
echo PREVIEW_MANAGED_CHECKOUT_READY
