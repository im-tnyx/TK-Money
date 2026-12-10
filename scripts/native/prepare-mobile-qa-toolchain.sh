#!/usr/bin/env bash
set -euo pipefail

# Use the hosted runner's JDK 17 and existing SDK license acceptance.
test "$(node -v)" = 'v24.22.3'
test "$(npm -v)" = '11.19.1'
export JAVA_HOME="${JAVA_HOME_17_X64:?JDK 17 unavailable}"
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="${ANDROID_HOME:?Android SDK unavailable}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
java -version 2>&1 | grep -E '^openjdk version "17[.]'
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
test -x "$sdk"
test -x "$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"
test -x "$JAVA_HOME/bin/keytool"
command -v python3 >/dev/null
command -v unzip >/dev/null
"$sdk" --sdk_root="$ANDROID_HOME" --channel=0 --install \
  "platforms;android-37.0" "build-tools;37.0.0" "build-tools;36.0.0" \
  "ndk;27.1.12297006" "cmake;3.22.1" </dev/null
test -s "$ANDROID_HOME/platforms/android-37.0/android.jar"
for version in 37.0.0 36.0.0; do
  test -x "$ANDROID_HOME/build-tools/$version/apksigner"
  test -x "$ANDROID_HOME/build-tools/$version/aapt"
  test -x "$ANDROID_HOME/build-tools/$version/aapt2"
  test -x "$ANDROID_HOME/build-tools/$version/zipalign"
done
grep -Eq '^Pkg.Revision[[:space:]]*=[[:space:]]*27[.]1[.]12297006[[:space:]]*$' "$ANDROID_HOME/ndk/27.1.12297006/source.properties"
test -x "$ANDROID_HOME/cmake/3.22.1/bin/cmake"
"$ANDROID_HOME/cmake/3.22.1/bin/cmake" --version | grep -E '^cmake version 3[.]22[.]1$'
printf 'JAVA_HOME=%s\nANDROID_HOME=%s\nANDROID_SDK_ROOT=%s\n' "$JAVA_HOME" "$ANDROID_HOME" "$ANDROID_SDK_ROOT" >> "$GITHUB_ENV"
printf '%s\n' "$JAVA_HOME/bin" >> "$GITHUB_PATH"
{
  printf '\n## Android toolchain preflight\n\n'
  printf 'Node: %s\n\nnpm: %s\n\n' "$(node -v)" "$(npm -v)"
  printf 'JDK: %s\n\n' "$(java -version 2>&1 | head -n 1)"
  printf 'Runner image: %s / %s\n\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}"
  printf 'SDK: android-37.0; build tools: 37.0.0, 36.0.0; NDK: 27.1.12297006; CMake: 3.22.1.\n\n'
  printf 'Expected Gradle wrapper: 9.4.1; generated wrapper and checksum verification deferred to QA2b.\n\n'
} >> "$GITHUB_STEP_SUMMARY"
