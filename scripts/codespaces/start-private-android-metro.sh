#!/usr/bin/env bash
# Owner-run only. The trusted Expo Go lifecycle remains manual on its existing ports.
set -euo pipefail
test "$(node -v)" = v24.22.3
export EXPO_NO_DOTENV=1
export TANIK_DBR07C_PRIVATE=1
export EXPO_PUBLIC_TANIK_DBR07C_PRIVATE=1
export TANIK_BACKUP_GOOGLE_NATIVE=1
export TANIK_GOOGLE_ANDROID_CLIENT_ID=335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com
export TANIK_GOOGLE_IOS_CLIENT_ID=335172208695-k93ac85nov4ba97pvkkb9c54b7tjf3i8.apps.googleusercontent.com
export TANIK_GOOGLE_WEB_CLIENT_ID=335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com
exec npx expo start --dev-client --localhost --port 8086
