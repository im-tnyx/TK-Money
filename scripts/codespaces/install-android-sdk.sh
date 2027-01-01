#!/usr/bin/env bash
# Owner-run once per new container, after reviewing and accepting Android licenses.
set -euo pipefail
test "$(node -v)" = v24.22.3
test "$(npm -v)" = 11.19.1
test "${ANDROID_HOME:?}" = /opt/android-sdk
test "${JAVA_HOME:?}" = /opt/tanik-jdk
"$JAVA_HOME/bin/java" -version 2>&1 | grep -Eq '^openjdk version "21[.]0[.]9'
test "$(id -un)" = node
test -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"

for package in 'platform-tools' 'platforms;android-37.0' 'build-tools;37.0.0' 'build-tools;36.0.0' \
  'ndk;27.1.12297006' 'cmake;3.22.1'; do
  "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$ANDROID_HOME" --channel=0 --install "$package" </dev/null
done

test -s "$ANDROID_HOME/platforms/android-37.0/android.jar"
test -x "$ANDROID_HOME/platform-tools/adb"
for tool in apksigner aapt2 zipalign; do test -x "$ANDROID_HOME/build-tools/37.0.0/$tool"; done
grep -Eq '^Pkg[.]Revision[[:space:]]*=[[:space:]]*27[.]1[.]12297006[[:space:]]*$' \
  "$ANDROID_HOME/ndk/27.1.12297006/source.properties"
grep -Eq '^Pkg[.]Revision[[:space:]]*=[[:space:]]*3[.]22[.]1[[:space:]]*$' \
  "$ANDROID_HOME/cmake/3.22.1/source.properties"
test -x "$ANDROID_HOME/cmake/3.22.1/bin/cmake"
printf 'Pinned Codespaces Android SDK verified.\n'
