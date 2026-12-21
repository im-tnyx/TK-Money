#!/usr/bin/env bash
# Selected PR Expo config cannot run with the Codespaces identity or credentials.
# Restore only behind a reviewed root-installed separate-UID host.
set -euo pipefail
printf 'Private Android Metro blocked: isolated launcher required.\n' >&2
exit 1
