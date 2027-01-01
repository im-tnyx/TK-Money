import assert from 'node:assert/strict';
import test from 'node:test';
import { expoGoDatabaseLocation, verifyDatabaseList } from '../../src/platform/accounts/expo-go-storage';
import { isExpoGoContentsCandidate, isScopedExpoGoOwner, isExpoGoScopedDatabaseDirectory, isIssuedV10RuntimeAdmission, resolveV10RuntimeAdmission,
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

const host = { applicationId: 'host.exp.exponent', nativeApplicationVersion: '58.0.7', expoVersion: '58.0.7' };
const go = { ...preview, expoGoHost: host, executionEnvironment: 'bare', appOwnership: null, expoVersion: undefined };

test('only the verified GO host and an issued reviewed preview can request the Contents capability', () => {
  const plain = resolveV10RuntimeAdmission(preview)!;
  assert.equal(isExpoGoContentsCandidate(plain), false);
  for (const dev of [true, false]) {
    const permit = resolveV10RuntimeAdmission({ ...go, dev })!;
    assert.equal(isScopedExpoGoOwner(permit), true);
    assert.equal(isExpoGoContentsCandidate(permit), true);
    assert.equal(isExpoGoContentsCandidate({ ...permit }), false);
    for (const change of [{ owner: 'other' }, { slug: 'other' }, { projectId: 'other' },
        { manifestRuntimeVersion: 'exposdk:57.0.0' }, { previewMarker: undefined }]) {
      const other = resolveV10RuntimeAdmission({ ...go, ...change, dev });
      assert.equal(isExpoGoContentsCandidate(other ?? undefined), false);
      if (!dev) assert.equal(other, null);
    }
  }
  for (const changes of [{ applicationId: 'com.tanik' }, { expoVersion: undefined },
    { nativeApplicationVersion: '58.0.8' }, { expoVersion: '58.0.8' }]) {
    assert.equal(resolveV10RuntimeAdmission({ ...go, expoGoHost: { ...host, ...changes } }), null);
  }
  assert.equal(resolveV10RuntimeAdmission({ ...go, platform: 'ios' }), null);
  assert.equal(resolveV10RuntimeAdmission({ ...go, appOwnership: 'standalone' }), null);
  assert.equal(resolveV10RuntimeAdmission({ ...go, scopeKey: null }), null);
});

test('Android Go passes the native scoped URI to SQLite and verifies the canonical main file', () => {
  const permit = resolveV10RuntimeAdmission(go)!;
  const root = '/data/data/host.exp.exponent/files';
  const doc = 'file:///data/user/0/host.exp.exponent/files/ExperienceData/%2540tnyx-23%252Ftanik/';
  const path = root + '/ExperienceData/%40tnyx-23%2Ftanik/SQLite';
  assert.deepEqual(expoGoDatabaseLocation(permit, doc, root + '/SQLite'), { directory: doc + 'SQLite', path });
  assert.throws(() => expoGoDatabaseLocation({ ...permit }, doc, root + '/SQLite'));
  for (const value of [doc.replace('tanik', 'other'), doc.replace('user/0', 'user/1'),
    doc.replace('host.exp.exponent', 'other'), doc.replace('%252F', '%2F'), doc + '?q',
    doc + '#frag', doc + '../', doc.replace('files', 'files/./'), 'file://' + root + '/', 'https://other']) {
    assert.throws(() => expoGoDatabaseLocation(permit, value, root + '/SQLite'), value);
  }
  assert.throws(() => expoGoDatabaseLocation(permit, doc, path.replace('tanik', 'other')));
  const file = path + '/test.db';
  verifyDatabaseList([{ name: 'main', file }], file);
  for (const rows of [[], [{ name: 'temp', file }], [{ name: 'main', file: file + '2' }],
    [{ name: 'main', file }, { name: 'extra', file }]]) assert.throws(() => verifyDatabaseList(rows, file));
});

test('iOS Go never changes the existing SQLite default to a different experience', () => {
  const permit = resolveV10RuntimeAdmission({ ...preview, platform: 'ios', expoVersion: '58.0.9',
    expoGoHost: { applicationId: 'host.exp.Exponent', nativeApplicationVersion: '58.0.9', expoVersion: '58.0.9' } })!;
  const document = '/var/mobile/Containers/Data/Application/ABC/Documents/ExponentExperienceData/@tnyx-23/tanik';
  const path = document + '/SQLite';
  assert.deepEqual(expoGoDatabaseLocation(permit, 'file://' + document, path), { path, directory: path });
  assert.throws(() => expoGoDatabaseLocation(permit, 'file://' + document, path.replace('/tanik/', '/other/')));
});
