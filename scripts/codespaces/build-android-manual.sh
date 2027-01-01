#!/usr/bin/env bash
# Convenience wrapper only. VS Code invokes the image-installed host directly.
set -euo pipefail
case "${1:-}:$#" in
  build:3|verify:4) exec /opt/tanik-android/scripts/codespaces/android-host.py "$@" ;;
  *) echo 'Expected build HEAD TREE or verify HEAD TREE PRIVATE_DIRECTORY.' >&2; exit 2 ;;
esac
