import assert from 'node:assert/strict';
import test from 'node:test';
import { isExpoGoScopedDatabaseDirectory, isIssuedV10RuntimeAdmission, resolveV10RuntimeAdmission,
  V10_EXPO_GO_PREVIEW_MARKER } from '../../src/platform/accounts/v10-runtime-admission';

const preview = {
  platform: 'android', dev: false, executionEnvironment: 'storeClient', appOwnership: 'expo',
  expoVersion: '58.1.3', manifestRuntimeVersion: 'exposdk:58.0.0', owner: 'tnyx-23', slug: 'tanik',
  projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5', previewMarker: V10_EXPO_GO_PREVIEW_MARKER,
  scopeKey: '@tnyx-23/tanik',
};

test('Android and iOS development and the debug QA APK retain development admission', () => {
  for (const platform of ['android', 'ios']) {
    for (const executionEnvironment of ['bare', 'standalone', 'storeClient']) {
      const permit = resolveV10RuntimeAdmission({ ...preview, platform, dev: true,
        executionEnvironment, previewMarker: undefined });
      assert.equal(permit?.kind, 'development');
      assert.equal(isIssuedV10RuntimeAdmission(permit ?? undefined), true);
    }
  }
});

test('only configured actual Expo Go on the reviewed project admits a non-DEV preview', () => {
  for (const platform of ['android', 'ios']) {
    const permit = resolveV10RuntimeAdmission({ ...preview, platform });
    assert.equal(permit?.kind, 'expo-go-preview');
    assert.equal(permit?.scopeKey, preview.scopeKey);
    assert.equal(isIssuedV10RuntimeAdmission(permit ?? undefined), true);
  }
  assert.equal(isIssuedV10RuntimeAdmission({ kind: 'expo-go-preview', platform: 'android', scopeKey: preview.scopeKey }), false);
});

test('release, web, missing and inconsistent preview facts fail closed', () => {
  const changes = [
    { platform: 'web' }, { platform: 'windows' }, { dev: undefined },
    { executionEnvironment: 'standalone' }, { executionEnvironment: 'bare' }, { executionEnvironment: 'unknown' },
    { appOwnership: null }, { appOwnership: 'unknown' }, { expoVersion: null },
    { manifestRuntimeVersion: 'fingerprint' }, { manifestRuntimeVersion: null },
    { owner: 'other' }, { slug: 'other' }, { projectId: 'other' },
    { previewMarker: undefined }, { previewMarker: '1' }, { scopeKey: null },
    { scopeKey: '../other' },
  ];
  for (const change of changes) assert.equal(resolveV10RuntimeAdmission({ ...preview, ...change }), null, JSON.stringify(change));
  assert.equal(resolveV10RuntimeAdmission({ ...preview, dev: true, executionEnvironment: 'unknown' }), null);
  assert.equal(resolveV10RuntimeAdmission({ ...preview, dev: true, platform: 'web' }), null);
});

test('Expo Go SQLite directory must be scoped to the current experience before open', () => {
  const key = preview.scopeKey;
  assert.equal(isExpoGoScopedDatabaseDirectory('android', key,
    '/data/user/0/host.exp.exponent/files/ExperienceData/%40tnyx-23%2Ftanik/SQLite'), true);
  assert.equal(isExpoGoScopedDatabaseDirectory('ios', key,
    '/var/mobile/Containers/Data/Application/ABC/Documents/ExponentExperienceData/@tnyx-23/tanik/SQLite'), true);
  for (const [platform, path] of [
    ['android', '/data/user/0/host.exp.exponent/files/SQLite'],
    ['android', '/data/user/0/host.exp.exponent/files/ExperienceData/other/SQLite'],
    ['ios', '/var/mobile/Containers/Data/Application/ABC/Documents/SQLite'],
    ['ios', '/var/mobile/Containers/Data/Application/ABC/Documents/ExponentExperienceData/other/SQLite'],
    ['web', '/data/ExperienceData/%40tnyx-23%2Ftanik/SQLite'],
  ]) assert.equal(isExpoGoScopedDatabaseDirectory(platform, key, path), false, path);
});


test('loaded SDK 58 manifest admits both platforms independently of native binary version', () => {
  for (const platform of ['android', 'ios']) {
    for (const expoRuntimeVersion of ['58.0.4', '2.35.0', null]) {
      const facts = { ...preview, platform, expoRuntimeVersion };
      assert.equal(resolveV10RuntimeAdmission(facts)?.kind, 'expo-go-preview');
    }
    for (const manifestRuntimeVersion of ['exposdk:57.0.0', 'exposdk:59.0.0', 'exposdk:58.1.0', undefined]) {
      assert.equal(resolveV10RuntimeAdmission({ ...preview, platform, manifestRuntimeVersion }), null);
    }
  }
});

test('Android scope encoding follows Java URLEncoder and malformed Unicode fails closed', () => {
  const scopeKey = "@owner/a!~*'()";
  assert.equal(isExpoGoScopedDatabaseDirectory('android', scopeKey,
    '/data/ExperienceData/%40owner%2Fa%21%7E*%27%28%29/SQLite'), true);
  assert.equal(isExpoGoScopedDatabaseDirectory('android', scopeKey,
    "/data/ExperienceData/%40owner%2Fa!~*'()/SQLite"), false);
  assert.equal(isExpoGoScopedDatabaseDirectory('ios', scopeKey,
    "/data/ExponentExperienceData/@owner/a!~*'()/SQLite"), true);
  assert.equal(resolveV10RuntimeAdmission({ ...preview, scopeKey: '\ud800' }), null);
  assert.equal(isExpoGoScopedDatabaseDirectory('android', '\ud800', '/data/SQLite'), false);
});
