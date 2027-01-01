#!/usr/bin/env bash
# Only the image-installed worker may run Expo config. No public tunnel.
set -euo pipefail
test "$#" = 2
exec /opt/tanik-android/scripts/codespaces/android-host.py metro "$1" "$2"
