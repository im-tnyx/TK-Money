import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../../', import.meta.url));
const configure = require('../../app.config.js');
const plugin = require('../../plugins/with-backup-google-development.js');
const fixture = () => structuredClone(require('../../app.json').expo);
const names = ['TANIK_BACKUP_GOOGLE_NATIVE', 'TANIK_EXPO_GO_PREVIEW', 'TANIK_GOOGLE_WEB_CLIENT_ID', 'TANIK_GOOGLE_ANDROID_CLIENT_ID', 'TANIK_GOOGLE_IOS_CLIENT_ID'];
// Synthetic public client IDs only. No configured Console client or Google interaction.
const ids = { TANIK_GOOGLE_WEB_CLIENT_ID: 'synthetic-audience.apps.googleusercontent.com', TANIK_GOOGLE_ANDROID_CLIENT_ID: 'synthetic-android.apps.googleusercontent.com', TANIK_GOOGLE_IOS_CLIENT_ID: 'synthetic-ios.apps.googleusercontent.com' };
function env(values = {}) { const result = { ...process.env }; for (const name of names) delete result[name]; return { ...result, ...values, CI: '1', EXPO_NO_TELEMETRY: '1' }; }
function scoped(values, work) { const prior = Object.fromEntries(names.map(k => [k, process.env[k]])); try { for (const k of names) delete process.env[k]; Object.assign(process.env, values); return work(); }
  finally { for (const k of names) { if (prior[k] === undefined) delete process.env[k]; else process.env[k] = prior[k]; } } }
function introspect(values = {}) {
  return JSON.parse(execFileSync(process.execPath, ['node_modules/expo/bin/cli', 'config', '--type', 'introspect', '--json'], { cwd: root, env: env(values), encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 }));
}

test('normal config preserves Tanik identities and adds only the explicit SecureStore policy without Google clients', () => scoped({}, () => {
  const config = configure({ config: fixture() }); assert.equal(config.android.package, 'com.tanik'); assert.equal(config.ios.bundleIdentifier, 'com.tanik');
  assert.deepEqual(config.plugins.at(-1), ['expo-secure-store', { configureAndroidBackup: true, faceIDPermission: false }]);
  assert.ok(!JSON.stringify(config).includes('synthetic-audience')); assert.ok(!config.plugins.some(p => Array.isArray(p) && p[0].includes('backup-google')));
}));

test('native development requires real supplied public client configuration and cannot select Expo Go preview', () => {
  scoped({ TANIK_BACKUP_GOOGLE_NATIVE: '1' }, () => assert.throws(() => configure({ config: fixture() }), /public Google/));
  scoped({ ...ids, TANIK_BACKUP_GOOGLE_NATIVE: '1', TANIK_EXPO_GO_PREVIEW: '1' }, () => assert.throws(() => configure({ config: fixture() }), /Expo Go/));
  scoped({ ...ids, TANIK_GOOGLE_WEB_CLIENT_ID: 'not-a-client', TANIK_BACKUP_GOOGLE_NATIVE: '1' }, () => assert.throws(() => configure({ config: fixture() }), /public Google/));
});

test('actual native introspection produces scoped client metadata and exactly the reviewed reversed iOS callback scheme', () => {
  const config = introspect({ ...ids, TANIK_BACKUP_GOOGLE_NATIVE: '1' }), mods = config._internal.modResults;
  const app = mods.android.manifest.manifest.application[0];
  const metadata = Object.fromEntries(app['meta-data'].filter(r => r.$['android:name'].startsWith('com.tanik.backup.')).map(r => [r.$['android:name'], r.$['android:value']]));
  assert.deepEqual(metadata, { 'com.tanik.backup.GOOGLE_DEVELOPMENT': 'true', 'com.tanik.backup.GOOGLE_AUDIENCE': ids.TANIK_GOOGLE_WEB_CLIENT_ID, 'com.tanik.backup.GOOGLE_CLIENT': ids.TANIK_GOOGLE_ANDROID_CLIENT_ID });
  const plist = mods.ios.infoPlist;
  assert.equal(plist.GIDClientID, ids.TANIK_GOOGLE_IOS_CLIENT_ID); assert.equal(plist.GIDServerClientID, ids.TANIK_GOOGLE_WEB_CLIENT_ID);
  assert.equal(plist.TanikBackupGoogleDevelopment, true);
  assert.equal(plist.CFBundleURLTypes.filter(r => r.CFBundleURLSchemes.includes('com.googleusercontent.apps.synthetic-ios')).length, 1);
});

test('generated SecureStore references and installed native resources exclude the actual shared-preference namespace without Face ID permission', () => {
  const config = introspect(), mods = config._internal.modResults, attrs = mods.android.manifest.manifest.application[0].$;
  assert.equal(attrs['android:fullBackupContent'], '@xml/secure_store_backup_rules'); assert.equal(attrs['android:dataExtractionRules'], '@xml/secure_store_data_extraction_rules');
  assert.equal(mods.ios.infoPlist.NSFaceIDUsageDescription, undefined); assert.equal(mods.ios.infoPlist.GIDClientID, undefined);
  const read = path => readFileSync(new URL('../../node_modules/expo-secure-store/android/src/main/' + path, import.meta.url), 'utf8');
  assert.match(read('res/xml/secure_store_backup_rules.xml'), /<exclude domain="sharedpref" path="SecureStore"\s*\/>/);
  const extraction = read('res/xml/secure_store_data_extraction_rules.xml');
  for (const mode of ['cloud-backup', 'device-transfer']) assert.match(extraction.match(new RegExp(`<${mode}>([\\s\\S]*?)<\\/${mode}>`))[1], /<exclude domain="sharedpref" path="SecureStore"\s*\/>/);
  assert.match(read('java/expo/modules/securestore/SecureStoreModule.kt'), /SHARED_PREFERENCES_NAME\s*=\s*"SecureStore"/);
});

test('native Google plugin refuses identity drift, unexpected secret/scope options and malformed public clients', () => {
  const config = { ...fixture(), android: { package: 'com.tanik' }, ios: { bundleIdentifier: 'com.tanik' } };
  const options = { enabled: true, audience: ids.TANIK_GOOGLE_WEB_CLIENT_ID, androidClientId: ids.TANIK_GOOGLE_ANDROID_CLIENT_ID, iosClientId: ids.TANIK_GOOGLE_IOS_CLIENT_ID };
  for (const extra of [{ clientSecret: 'synthetic-forbidden' }, { scope: 'https://www.googleapis.com/auth/drive' }, { audience: 'bad' }]) assert.throws(() => plugin(structuredClone(config), { ...options, ...extra }), /configuration required/);
  assert.throws(() => plugin({ ...config, android: { package: 'other.app' } }, options), /configuration required/);
});

test('autolinking uses the real local module with Apple debug-only registration and Android debug-only SDK dependencies', () => {
  const resolve = platform => JSON.parse(execFileSync(process.execPath, ['node_modules/expo-modules-autolinking/bin/expo-modules-autolinking', 'resolve', '--platform', platform, '--json'], { cwd: root, env: env(), encoding: 'utf8', timeout: 30000 }));
  const apple = resolve('apple').modules.find(m => m.packageName === 'tanik-backup-google-candidate');
  assert.equal(apple.debugOnly, true); assert.deepEqual(apple.appDelegateSubscribers, ['TanikBackupGoogleAppDelegate']);
  const android = resolve('android').modules.find(m => m.packageName === 'tanik-backup-google-candidate');
  assert.equal(android.projects[0].modules[0].classifier, 'com.tanik.backup.google.TanikBackupGoogleModule');
  const gradle = readFileSync(new URL('../../modules/backup-google/android/build.gradle', import.meta.url), 'utf8');
  assert.equal((gradle.match(/debugImplementation '/g) ?? []).length, 6); assert.doesNotMatch(gradle, /^\s*implementation /m);
  const release = readFileSync(new URL('../../modules/backup-google/android/src/release/java/com/tanik/backup/google/TanikBackupGoogleModule.kt', import.meta.url), 'utf8');
  assert.doesNotMatch(release, /import com\.google|GoogleSession|GoogleHttp/); assert.match(release, /Function\("facts"\).*null/);
  const podspec = readFileSync(new URL('../../modules/backup-google/ios/TanikBackupGoogle.podspec', import.meta.url), 'utf8');
  assert.doesNotMatch(podspec, /s\.dependency '(?:GoogleSignIn|AppAuth)'/);
  assert.match(podspec, /spm_dependency\(s, url: 'https:\/\/github\.com\/google\/GoogleSignIn-iOS\.git'/);
  assert.match(podspec, /version: '10\.1\.0'/); assert.match(podspec, /version: '3\.1\.0'/);
  assert.match(readFileSync(new URL('../../node_modules/react-native/scripts/react_native_pods.rb', import.meta.url), 'utf8'), /def spm_dependency\(spec, url:, requirement:, products:\)/);
});
