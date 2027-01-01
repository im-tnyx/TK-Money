#!/usr/bin/env bash
set -euo pipefail

fail() {
  printf '[android-toolchain] FAIL: %s (exit %s)\n' "$1" "${2:-1}" >&2
  exit "${2:-1}"
}

check() {
  local label="$1"
  shift
  printf '[android-toolchain] Check: %s\n' "$label"
  if "$@"; then
    return 0
  else
    fail "$label" "$?"
  fi
}

# Keep QA on JDK 17; the reviewed Google development build opts into JDK 21.
node_version=$(node -v) || fail 'Read Node version' "$?"
npm_version=$(npm -v) || fail 'Read npm version' "$?"
check "Node v24.22.3 (actual: $node_version)" test "$node_version" = 'v24.22.3'
check "npm 11.19.1 (actual: $npm_version)" test "$npm_version" = '11.19.1'
case "${TANIK_GOOGLE_DEV_JDK21:-0}" in
  0) export JAVA_HOME="${JAVA_HOME_17_X64:?JDK 17 unavailable}"; jdk_major=17 ;;
  1) export JAVA_HOME="${JAVA_HOME_21_X64:?JDK 21 unavailable}"; jdk_major=21 ;;
  *) fail 'Unsupported Google development JDK selector' ;;
esac
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="${ANDROID_HOME:?Android SDK unavailable}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
java_version=$(java -version 2>&1) || fail 'Read JDK version' "$?"
java_banner=${java_version%%$'\n'*}
check "JDK $jdk_major (actual: $java_banner)" grep -Eq "^openjdk version \"${jdk_major}[.]" <<< "$java_version"
sdk="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
check 'SDK manager executable' test -x "$sdk"
check 'APK analyzer executable' test -x "$ANDROID_HOME/cmdline-tools/latest/bin/apkanalyzer"
check 'JDK keytool executable' test -x "$JAVA_HOME/bin/keytool"
check 'Python 3 available' command -v python3
check 'unzip available' command -v unzip

# Install each exact stable package separately so the failing package is visible.
# Do not change the version baseline or accept licenses automatically.
for package in 'platforms;android-37.0' 'build-tools;37.0.0' 'build-tools;36.0.0' \
  'ndk;27.1.12297006' 'cmake;3.22.1'; do
  check "Install SDK package $package" "$sdk" --sdk_root="$ANDROID_HOME" --channel=0 --install "$package" </dev/null
done
check 'Android platform android-37.0 android.jar exists and is nonempty' test -s "$ANDROID_HOME/platforms/android-37.0/android.jar"
if [[ ! -x "$ANDROID_HOME/platform-tools/adb" ]]; then
  check 'Install missing platform-tools' "$sdk" --sdk_root="$ANDROID_HOME" --channel=0 --install platform-tools </dev/null
fi
check 'SDK platform-tools provisioned before isolated build' test -x "$ANDROID_HOME/platform-tools/adb"
for version in 37.0.0 36.0.0; do
  for tool in apksigner aapt aapt2 zipalign; do
    check "Build tools $version/$tool executable" test -x "$ANDROID_HOME/build-tools/$version/$tool"
  done
done
check 'NDK 27.1.12297006 source.properties exists and is readable' test -r "$ANDROID_HOME/ndk/27.1.12297006/source.properties"
check 'NDK 27.1.12297006 package revision' grep -Eq '^Pkg[.]Revision[[:space:]]*=[[:space:]]*27[.]1[.]12297006[[:space:]]*$' "$ANDROID_HOME/ndk/27.1.12297006/source.properties"
check 'CMake 3.22.1 source.properties exists and is readable' test -r "$ANDROID_HOME/cmake/3.22.1/source.properties"
check 'CMake 3.22.1 package revision' grep -Eq '^Pkg[.]Revision[[:space:]]*=[[:space:]]*3[.]22[.]1[[:space:]]*$' "$ANDROID_HOME/cmake/3.22.1/source.properties"
cmake="$ANDROID_HOME/cmake/3.22.1/bin/cmake"
check 'CMake 3.22.1 executable' test -x "$cmake"
cmake_version=$("$cmake" --version) || fail 'Read CMake version' "$?"
cmake_banner=${cmake_version%%$'\n'*}
check "CMake 3.22.1 (actual: $cmake_banner)" grep -Eq '^cmake version 3[.]22[.]1(-g[0-9a-f]{7,40})?$' <<< "$cmake_banner"
printf 'JAVA_HOME=%s\nANDROID_HOME=%s\nANDROID_SDK_ROOT=%s\n' "$JAVA_HOME" "$ANDROID_HOME" "$ANDROID_SDK_ROOT" >> "$GITHUB_ENV"
printf '%s\n' "$JAVA_HOME/bin" >> "$GITHUB_PATH"
{
  printf '\n## Android toolchain preflight\n\n'
  printf 'Node: %s\n\nnpm: %s\n\n' "$node_version" "$npm_version"
  printf 'JDK: %s\n\n' "$java_banner"
  printf 'Runner image: %s / %s\n\n' "${ImageOS:-unknown}" "${ImageVersion:-unknown}"
  printf 'SDK: android-37.0; build tools: 37.0.0, 36.0.0; NDK: 27.1.12297006; CMake: 3.22.1.\n\n'
  printf 'CMake executable: %s\n\n' "$cmake_banner"
  printf 'Expected Gradle wrapper: 9.4.1; generated wrapper and checksum verification deferred to QA2b.\n\n'
} >> "$GITHUB_STEP_SUMMARY"
printf '[android-toolchain] PASS: pinned Android toolchain verified\n'
