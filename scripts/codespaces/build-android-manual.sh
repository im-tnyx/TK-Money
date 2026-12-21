#!/usr/bin/env bash
# The Codespaces build/verification task is disabled until selected PR code
# runs behind a reviewed root-installed isolated host with no owner credentials.
set -euo pipefail
case "${1:-}" in
  build|verify) printf 'Codespaces Android candidate blocked: isolated build host required.\n' >&2; exit 1 ;;
  *) printf 'Unsupported Codespaces Android action.\n' >&2; exit 1 ;;
esac
