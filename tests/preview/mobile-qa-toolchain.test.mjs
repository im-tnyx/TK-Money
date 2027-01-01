import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('../../scripts/native/prepare-mobile-qa-toolchain.sh', import.meta.url));
const packages = ['platforms;android-37.0', 'build-tools;37.0.0', 'build-tools;36.0.0', 'ndk;27.1.12297006', 'cmake;3.22.1'];
const linux = { skip: process.platform !== 'linux' };

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'tanik toolchain '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sdk = join(root, 'sdk'), jdk = join(root, 'jdk'), bin = join(jdk, 'bin');
  function file(path, content, mode = 0o644) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, { mode });
  }
  function executable(path, body = 'exit 0') {
    file(path, '#!/bin/bash\n' + body + '\n', 0o755);
  }
  executable(join(bin, 'node'), "printf 'v24.22.3\\n'");
  executable(join(bin, 'npm'), "printf '11.19.1\\n'");
  executable(join(bin, 'java'), 'printf \'openjdk version "17.0.21"\\nJDK fixture\\n\' >&2');
  for (const tool of ['keytool', 'python3', 'unzip']) executable(join(bin, tool));
  executable(join(sdk, 'cmdline-tools/latest/bin/apkanalyzer'));
  executable(join(sdk, 'cmdline-tools/latest/bin/sdkmanager'), [
    '[[ "$#" == 4 && "$1" == "--sdk_root=$ANDROID_HOME" && "$2" == --channel=0 && "$3" == --install ]] || exit 90',
    'if read -r unexpected; then exit 91; fi',
    'printf "%s\\n" "$4" >> "$MOCK_INSTALL_LOG"',
    'if [[ "$4" == "${MOCK_FAIL_PACKAGE:-}" ]]; then exit 23; fi',
    'exit 0',
  ].join('\n'));
  file(join(sdk, 'platforms/android-37.0/android.jar'), 'synthetic');
  executable(join(sdk, 'platform-tools/adb'));
  for (const version of ['37.0.0', '36.0.0']) {
    for (const tool of ['apksigner', 'aapt', 'aapt2', 'zipalign']) executable(join(sdk, 'build-tools', version, tool));
  }
  file(join(sdk, 'ndk/27.1.12297006/source.properties'), 'Pkg.Revision = 27.1.12297006\n');
  file(join(sdk, 'cmake/3.22.1/source.properties'), 'Pkg.Revision = 3.22.1\n');
  executable(join(sdk, 'cmake/3.22.1/bin/cmake'), "printf 'cmake version 3.22.1\\n\\nCMake fixture\\n'");
  const env = { PATH: bin + ':/usr/bin:/bin', HOME: root, JAVA_HOME_17_X64: jdk, ANDROID_HOME: sdk,
    GITHUB_ENV: join(root, 'github-env'), GITHUB_PATH: join(root, 'github-path'), GITHUB_STEP_SUMMARY: join(root, 'summary'),
    MOCK_INSTALL_LOG: join(root, 'installed'), ImageOS: 'ubuntu24', ImageVersion: 'fixture' };
  function run(extra = {}) {
    const result = spawnSync('bash', [script], { env: { ...env, ...extra }, encoding: 'utf8', timeout: 10000 });
    assert.ifError(result.error);
    return result;
  }
  function failed(result, message, status = 1) {
    assert.equal(result.status, status, result.stdout + result.stderr);
    assert.ok(result.stderr.includes('[android-toolchain] FAIL: ' + message), result.stderr);
    for (const path of [env.GITHUB_ENV, env.GITHUB_PATH, env.GITHUB_STEP_SUMMARY]) assert.equal(existsSync(path), false, path);
  }
  return { sdk, bin, env, file, executable, run, failed };
}

test('Android toolchain preflight preserves all exact package pins and publishes only verified setup', linux, t => {
  const f = fixture(t), result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(readFileSync(f.env.MOCK_INSTALL_LOG, 'utf8').trim().split('\n'), packages);
  assert.match(result.stdout, /PASS: pinned Android toolchain verified/);
  assert.ok(readFileSync(f.env.GITHUB_ENV, 'utf8').includes('ANDROID_SDK_ROOT=' + f.sdk + '\n'));
  assert.equal(readFileSync(f.env.GITHUB_PATH, 'utf8'), f.bin + '\n');
  assert.match(readFileSync(f.env.GITHUB_STEP_SUMMARY, 'utf8'), /Android toolchain preflight/);
});

test('Google development explicitly selects JDK 21 while QA default remains JDK 17', linux, t => {
  const f = fixture(t);
  f.executable(join(f.bin, 'java'), 'printf \'openjdk version "21.0.9"\\nJDK fixture\\n\' >&2');
  const result = f.run({ TANIK_GOOGLE_DEV_JDK21: '1', JAVA_HOME_21_X64: f.env.JAVA_HOME_17_X64 });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(readFileSync(f.env.GITHUB_STEP_SUMMARY, 'utf8'), /JDK: openjdk version "21\.0\.9"/);
});

test('Google JDK selector and version mismatch fail closed', linux, t => {
  const unsupported = fixture(t);
  unsupported.failed(unsupported.run({ TANIK_GOOGLE_DEV_JDK21: '2' }), 'Unsupported Google development JDK selector');
  const wrong = fixture(t);
  wrong.failed(wrong.run({ TANIK_GOOGLE_DEV_JDK21: '1', JAVA_HOME_21_X64: wrong.env.JAVA_HOME_17_X64 }),
    'JDK 21 (actual: openjdk version "17.0.21")');
});

test('SDK install failure identifies exact package and preserves status without continuing', linux, t => {
  const f = fixture(t);
  f.failed(f.run({ MOCK_FAIL_PACKAGE: packages[3] }), 'Install SDK package ' + packages[3], 23);
  assert.deepEqual(readFileSync(f.env.MOCK_INSTALL_LOG, 'utf8').trim().split('\n'), packages.slice(0, 4));
});

test('missing platform jar identifies the exact validation gate', linux, t => {
  const f = fixture(t);
  rmSync(join(f.sdk, 'platforms/android-37.0/android.jar'));
  f.failed(f.run(), 'Android platform android-37.0 android.jar');
});

test('missing build-tools executable identifies its pinned version and name', linux, t => {
  const f = fixture(t);
  rmSync(join(f.sdk, 'build-tools/36.0.0/aapt2'));
  f.failed(f.run(), 'Build tools 36.0.0/aapt2 executable');
});

test('missing platform-tools requires a verified install before isolated Gradle', linux, t => {
  const f = fixture(t);
  rmSync(join(f.sdk, 'platform-tools/adb'));
  f.failed(f.run(), 'SDK platform-tools provisioned before isolated build');
  assert.deepEqual(readFileSync(f.env.MOCK_INSTALL_LOG, 'utf8').trim().split('\n'), [...packages,'platform-tools']);
});

test('wrong NDK revision fails closed with the package verification diagnostic', linux, t => {
  const f = fixture(t);
  f.file(join(f.sdk, 'ndk/27.1.12297006/source.properties'), 'Pkg.Revision = 27.2.0\n');
  f.failed(f.run(), 'NDK 27.1.12297006 package revision');
});

test('wrong CMake version fails closed with expected and observed banners', linux, t => {
  const f = fixture(t);
  f.executable(join(f.sdk, 'cmake/3.22.1/bin/cmake'), "printf 'cmake version 3.22.2\\n'");
  f.failed(f.run(), 'CMake 3.22.1 (actual: cmake version 3.22.2)');
});

test('failed version command cannot pass by printing an expected version', linux, t => {
  const f = fixture(t);
  f.executable(join(f.bin, 'node'), "printf 'v24.22.3\\n'; exit 7");
  f.failed(f.run(), 'Read Node version', 7);
  assert.equal(existsSync(f.env.MOCK_INSTALL_LOG), false);
});

test('actual Android SDK CMake Git build suffix is accepted and recorded', linux, t => {
  const f = fixture(t);
  f.executable(join(f.sdk, 'cmake/3.22.1/bin/cmake'), "printf 'cmake version 3.22.1-g37088a8\\n\\nCMake fixture\\n'");
  const result = f.run();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(readFileSync(f.env.GITHUB_STEP_SUMMARY, 'utf8'), /cmake version 3\.22\.1-g37088a8/);
});

test('CMake package revision must also match the pinned SDK package', linux, t => {
  const f = fixture(t);
  f.file(join(f.sdk, 'cmake/3.22.1/source.properties'), 'Pkg.Revision = 3.22.2\n');
  f.failed(f.run(), 'CMake 3.22.1 package revision');
});

test('CMake prerelease, malformed Git suffix and incorrect patch fail closed', linux, async t => {
  for (const banner of ['3.22.1-rc1','3.22.1-gabc','3.22.1-gxyz1234','3.22.10-g37088a8','3.22.2-g37088a8','3.22.1 arbitrary']) {
    await t.test(banner, sub => {
      const f = fixture(sub);
      f.executable(join(f.sdk, 'cmake/3.22.1/bin/cmake'), "printf 'cmake version " + banner + "\\n'");
      f.failed(f.run(), 'CMake 3.22.1 (actual: cmake version ' + banner + ')');
    });
  }
});
