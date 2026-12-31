import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { NATIVE_BASELINES, selectNativeBaseline, verifyInstalledNativeBaseline, verifyNativeTemplate, EXPO_HOST_FACTORY_PATH } from '../../scripts/native/mobile-qa-native-baseline.mjs';
import { validateLock } from '../../scripts/native/prepare-mobile-qa-workspace.mjs';

const root = new URL('../../', import.meta.url);
function fixture(baseline) {
  const manifest = { name: 'tk-money', version: '0.1.0', private: true, main: 'expo-router/entry',
    engines: { node: '^24.3.0' }, dependencies: { ...baseline.direct } };
  const lock = { name: manifest.name, version: manifest.version, lockfileVersion: 3,
    packages: { '': { name: manifest.name, version: manifest.version, dependencies: { ...manifest.dependencies } },
      ...structuredClone(baseline.packages) } };
  return { manifest, lock };
}

for (const [version, baseline] of Object.entries(NATIVE_BASELINES)) {
  test('exact reviewed native tuple admits Expo ' + version + ' without combining releases', () => {
    const { manifest, lock } = fixture(baseline);
    const versions = validateLock(manifest, lock);
    assert.equal(versions.expo, version);
    assert.deepEqual(Object.keys(versions), ['expo', 'react-native', '@react-native/gradle-plugin', '@expo/config-plugins', '@expo/prebuild-config']);
    assert.equal(selectNativeBaseline(lock), baseline);
    assert.ok(Object.isFrozen(baseline.packages));
  });
  test('every pinned version, tarball, SRI and direct range fails closed on drift: ' + version, () => {
    for (const path of Object.keys(baseline.packages)) {
      for (const key of ['version', 'resolved', 'integrity']) {
        const { manifest, lock } = fixture(baseline);
        lock.packages[path][key] += '-unreviewed';
        assert.throws(() => validateLock(manifest, lock), /Unsupported locked native baseline/, path + ':' + key);
      }
      const { lock } = fixture(baseline); delete lock.packages[path];
      assert.throws(() => selectNativeBaseline(lock), /Unsupported locked native baseline/);
    }
    for (const name of Object.keys(baseline.direct)) {
      const { manifest, lock } = fixture(baseline);
      manifest.dependencies[name] = lock.packages[''].dependencies[name] = '*';
      assert.throws(() => validateLock(manifest, lock), /Unsupported native dependency combination/);
    }
    const other = Object.values(NATIVE_BASELINES).find(x => x !== baseline);
    for (const path of Object.keys(baseline.packages).filter(p => p !== 'node_modules/expo' && baseline.packages[p].version !== other.packages[p]?.version)) {
      const { lock } = fixture(baseline);
      if (other.packages[path]) lock.packages[path] = { ...other.packages[path] };
      else delete lock.packages[path];
      assert.throws(() => selectNativeBaseline(lock), /Unsupported locked native baseline/, path);
    }
    for (const path of baseline.absentPaths ?? []) {
      const { lock } = fixture(baseline);
      lock.packages[path] = { ...NATIVE_BASELINES['58.1.4'].packages[path] };
      assert.throws(() => selectNativeBaseline(lock), /Unsupported mixed native baseline/, path);
    }
  });
  test('installed packages and exact native host bytes are rechecked independently: ' + version, () => {
    const { lock } = fixture(baseline);
    const factory = readFileSync(new URL(EXPO_HOST_FACTORY_PATH, root));
    const read = path => path === EXPO_HOST_FACTORY_PATH ? factory : JSON.stringify({ version: baseline.packages[path.replace(/\/package\.json$/, '')].version });
    assert.equal(verifyInstalledNativeBaseline(lock, read), baseline);
    for (const path of Object.keys(baseline.packages))
      assert.throws(() => verifyInstalledNativeBaseline(lock, p => p === path + '/package.json' ? '{"version":"0.0.0"}' : read(p)), /Installed native baseline mismatch/);
    assert.throws(() => verifyInstalledNativeBaseline(lock, p => p === EXPO_HOST_FACTORY_PATH ? Buffer.concat([factory, Buffer.from('\n')]) : read(p)), /Unreviewed Expo native host factory/);
  });
}

test('unknown, missing and prototype-named Expo versions never select a baseline', () => {
  for (const version of ['58.1.1', '58.1.6', '59.0.0', '58.1.3-beta.1', '58.1.4-beta.1', 'toString', '__proto__', null, 58]) {
    const { lock } = fixture(NATIVE_BASELINES['58.1.2']); lock.packages['node_modules/expo'].version = version;
    assert.throws(() => selectNativeBaseline(lock), /Unsupported locked native baseline: expo/);
  }
  assert.throws(() => selectNativeBaseline({}), /Unsupported locked native baseline: expo/);
});

test('actual installed template is pinned and unknown bytes or forged policy cannot authorize prebuild', () => {
  const lock = JSON.parse(readFileSync(new URL('package-lock.json', root)));
  const baseline = selectNativeBaseline(lock), bytes = readFileSync(new URL('node_modules/expo/template.tgz', root));
  verifyNativeTemplate(baseline, bytes);
  assert.throws(() => verifyNativeTemplate(baseline, Buffer.concat([bytes, Buffer.from('drift')])));
  assert.throws(() => verifyNativeTemplate({ ...baseline }, bytes));
});

test('trusted workspace, native preparation, compilation and verifier all enforce the central policy', () => {
  const read = name => readFileSync(new URL('scripts/native/' + name, root), 'utf8');
  assert.match(read('prepare-mobile-qa-workspace.mjs'), /const baseline=selectNativeBaseline\(lock\)/);
  for (const name of ['prepare-mobile-qa-native.mjs', 'compile-mobile-qa-apk.mjs', 'verify-mobile-qa-apk.mjs']) {
    const source = read(name);
    assert.match(source, /from '\.\/mobile-qa-native-baseline\.mjs'/);
    assert.match(source, /verifyInstalledNativeBaseline\(lock,|verifyInstalledNativeBaseline\(json\(regular\(root,'package-lock.json'\)\)/);
    assert.doesNotMatch(source, /\[\['expo','58\.1\.[23]'\]/);
  }
  const prepare = read('prepare-mobile-qa-native.mjs');
  assert.ok(prepare.indexOf('const baseline=verifyInstalledNativeBaseline') < prepare.indexOf('const original=req(configPath)'));
  assert.ok(prepare.indexOf('verifyNativeTemplate(baseline,readFileSync(template))') < prepare.indexOf("[cli,'prebuild'"));
});
