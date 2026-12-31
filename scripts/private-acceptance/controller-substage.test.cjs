const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const sentinel = 'SYNTHETIC_SECRET_MUST_NOT_ESCAPE';
function load(relative, modules) {
  const source = fs.readFileSync(`${__dirname}/../../${relative}`, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  const context = { exports: {}, __DEV__: true, process: { env: {} },
    require(name) { if (Object.hasOwn(modules, name)) return modules[name]; throw Error(`Unexpected mock import ${name}`); } };
  vm.runInNewContext(code, context, { filename: relative });
  return context.exports;
}
function acceptance(options = {}) {
  const events = [], calls = [];
  const candidate = { async createNativeGoogleDrive() {
    calls.push('native'); if (options.nativeFails) throw Error(sentinel);
    return { authorization: {}, provider: {}, close() {} };
  }, async close() { calls.push('close'); if (options.cleanupFails) throw Error(sentinel); } };
  const modules = {
    './native-backup-candidate': { async openNativeBackupCandidate() {
      calls.push('candidate'); if (options.candidateFails) throw Error(sentinel); return candidate;
    } },
    './native-data-management': { openMemoryValidation() {} },
    '../../data/maintenance/financial-image': { validateRestoreImage() {} },
    '../../data/backup/container': { backupDigest() {} },
    '../../data/backup/v2-container': { openV2Backup() {} },
  };
  const api = load('src/platform/backup/native-google-acceptance.ts', modules);
  const input = { syntheticData: true, providerAcceptanceAuthorized: true, installation: 'unknown',
    privateDiagnostic(stage, outcome) { events.push(`${stage}:${outcome}`); if (options.loggerFails) throw Error(sentinel); } };
  return { api, input, events, calls };
}
test('real controller entry reports ordered successful synthetic boundaries', async () => {
  const h = acceptance();
  await h.api.openGoogleDriveAcceptance(h.input);
  assert.deepEqual(h.events, ['controller_request:reached', 'controller_request:completed',
    'candidate_open:reached', 'candidate_open:completed', 'native_google_open:reached',
    'native_google_open:completed', 'controller_interface:reached', 'controller_interface:completed']);
  assert.deepEqual(h.calls, ['candidate', 'native']);
});
test('real controller entry distinguishes request rejection and candidate exception', async () => {
  const denied = acceptance();
  await assert.rejects(denied.api.openGoogleDriveAcceptance({ ...denied.input, syntheticData: false }));
  assert.deepEqual(denied.events, ['controller_request:reached', 'controller_request:rejected']);
  assert.deepEqual(denied.calls, []);
  const failed = acceptance({ candidateFails: true });
  await assert.rejects(failed.api.openGoogleDriveAcceptance(failed.input), e => e.message === sentinel);
  assert.deepEqual(failed.events.slice(-2), ['candidate_open:reached', 'candidate_open:exception']);
});
test('real controller entry reports native failure and cleanup without changing rejection', async () => {
  const h = acceptance({ nativeFails: true });
  await assert.rejects(h.api.openGoogleDriveAcceptance(h.input), e => e.message === sentinel);
  assert.deepEqual(h.events.slice(-4), ['native_google_open:reached', 'native_google_open:exception',
    'candidate_cleanup:reached', 'candidate_cleanup:completed']);
  assert.deepEqual(h.calls, ['candidate', 'native', 'close']);
  const noisy = acceptance({ nativeFails: true, loggerFails: true });
  await assert.rejects(noisy.api.openGoogleDriveAcceptance(noisy.input), e => e.message === sentinel);
});

function candidateHarness(failAt) {
  const events = [], calls = [];
  const fail = id => { calls.push(id); if (failAt === id) throw Error(sentinel); };
  const database = name => ({ async execAsync() { fail(`${name}:schema`); }, async closeAsync() { calls.push(`${name}:close`); } });
  const modules = {
    '../../data/backup/google-drive-candidate': { createGoogleDriveBackupCandidate() {} },
    '../../data/backup/google-drive-authorization': { createGoogleDriveAuthorization() {} },
    './native-enrollment-history': { async openNativeEnrollmentHistory() { fail('history'); return {}; } },
    './native-lifecycle-status': { async invalidateNativeBackupLifecycle() { calls.push('lifecycle-invalidation'); } },
    '../../data/backup/development-admission': { admitBackupDevelopment() { fail('admission'); return {}; },
      requireBackupDevelopment() {} },
    '../../data/backup/protected-custody': { CustodyError: class extends Error {},
      createProtectedCustody() { fail('custody'); return { invalidate() {} }; } },
    '../../data/backup/durable-cloud-journal': { createDurableCloudJournal() { fail('journal'); return {}; } },
    '../../data/backup/v2-artifacts': { createDevelopmentV2Artifacts() { fail('artifacts'); return {}; },
      captureDevelopmentBackupPayload() {} },
    '../../data/backup/preference-snapshot': { withBackupPreferences() {} },
    '../accounts/v10-runtime-admission': { isIssuedV10RuntimeAdmission() { return true; } },
    './local-backup-files': { verifyBackupDirectory() { fail('directory'); },
      async openLocalBackupFiles() { fail('files'); return {}; } },
    './native-protected-store': { createNativeProtectedStore() { fail('store'); return {}; } },
    './native-backup-metadata': { async createNativeBackupMetadata() { fail('metadata-port'); return {}; } },
    './native-backup-keys': { withNativeBackupKeys() {} },
    'react-native': { __esModule: true, get AppState() { fail('rn:appstate'); fail('rn-exports');
      return { currentState: 'active', addEventListener() { fail('subscription'); return { remove() {} }; } }; },
      get Platform() { fail('rn:platform'); return { OS: 'android' }; } },
    'expo-constants': { __esModule: true, get default() { fail('constants-default');
      return { executionEnvironment: 'bare' }; } },
    'expo-secure-store': {},
    'expo-crypto': { async getRandomBytesAsync() { fail('random'); return new Uint8Array(16); } },
    'expo-sqlite': { defaultDatabaseDirectory: '/synthetic/SQLite', async openDatabaseAsync(name) {
      const which = name.includes('custody') ? 'lock' : 'metadata'; fail(`${which}:open`); return database(which);
    } },
    'expo-file-system': { Paths: { document: { uri: 'file:///synthetic' } } },
    './native-google-development': { async openNativeGoogleDriveDevelopment() {
      fail('google-binding'); return { close() {} };
    } },
  };
  for (const [name, id] of [['react-native', 'rn-import'], ['expo-constants', 'constants-import']]) {
    const module = modules[name];
    Object.defineProperty(modules, name, { get() { fail(id); return module; } });
  }
  const api = load('src/platform/backup/native-backup-candidate.ts', modules);
  const input = { syntheticData: true, androidBackupExclusionVerified: true,
    admission: { kind: 'development', platform: 'android' }, owner: { backupUnavailableReason() { return null; } },
    privateDiagnostic(stage, outcome) { events.push(`${stage}:${outcome}`); } };
  return { api, input, events, calls };
}
test('real candidate initialization reports reached and completed stages in order', async () => {
  const h = candidateHarness();
  const candidate = await h.api.openNativeBackupCandidate(h.input);
  const reached = h.events.filter(x => x.endsWith(':reached')).map(x => x.split(':')[0]);
  const completed = h.events.filter(x => x.endsWith(':completed')).map(x => x.split(':')[0]);
  assert.deepEqual(reached.slice(1, 5), completed.slice(0, 4));
  assert.deepEqual(reached.slice(5), completed.slice(5));
  assert.equal(completed[4], 'candidate_runtime_imports');
  assert.equal(reached[0], 'candidate_runtime_imports');
  assert.equal(reached.at(-1), 'candidate_interface');
  assert.ok(h.calls.indexOf('lifecycle-invalidation') > h.calls.indexOf('constants-default'));
  assert.ok(h.calls.indexOf('lifecycle-invalidation') < h.calls.indexOf('directory'));
  await candidate.close();
});
test('original candidate import and export substages preserve exact successful order', async () => {
  const h = candidateHarness();
  const candidate = await h.api.openNativeBackupCandidate(h.input);
  assert.deepEqual(h.events.slice(0, 10), [
    'candidate_runtime_imports:reached',
    'candidate_react_native_import:reached', 'candidate_react_native_import:completed',
    'candidate_react_native_exports:reached', 'candidate_react_native_exports:completed',
    'candidate_expo_constants_import:reached', 'candidate_expo_constants_import:completed',
    'candidate_expo_constants_default:reached', 'candidate_expo_constants_default:completed',
    'candidate_runtime_imports:completed',
  ]);
  assert.deepEqual(h.calls.filter(x => ['rn-import', 'rn:appstate', 'rn:platform',
    'constants-import', 'constants-default'].includes(x)),
  ['rn-import', 'rn:appstate', 'rn:platform', 'constants-import', 'constants-default']);
  await candidate.close();
});
test('each original import or export failure reports only its reached substage and outer exception', async () => {
  const stages = [
    ['rn-import', 'candidate_react_native_import'],
    ['rn-exports', 'candidate_react_native_exports'],
    ['constants-import', 'candidate_expo_constants_import'],
    ['constants-default', 'candidate_expo_constants_default'],
  ];
  for (let i = 0; i < stages.length; i++) {
    const [inject, failedStage] = stages[i];
    const h = candidateHarness(inject);
    await assert.rejects(h.api.openNativeBackupCandidate(h.input), e => e.message === sentinel, inject);
    const expected = ['candidate_runtime_imports:reached'];
    for (let j = 0; j <= i; j++) {
      const stage = stages[j][1];
      expected.push(`${stage}:reached`, `${stage}:${j === i ? 'exception' : 'completed'}`);
    }
    expected.push('candidate_runtime_imports:exception');
    assert.deepEqual(h.events, expected, inject);
    assert.equal(h.events.some(x => x.startsWith('candidate_admission:')), false, inject);
    assert.equal(h.calls.some(x => x.includes('open') || x.includes('schema')), false, inject);
    assert.equal(h.events.join('|').includes(sentinel), false, inject);
  }
});
test('absent or throwing diagnostic callbacks leave original import behavior intact', async () => {
  const absent = candidateHarness('rn-import');
  delete absent.input.privateDiagnostic;
  await assert.rejects(absent.api.openNativeBackupCandidate(absent.input), e => e.message === sentinel);
  const noisy = candidateHarness('constants-default');
  noisy.input.privateDiagnostic = () => { throw Error('LOGGER_FAILURE'); };
  await assert.rejects(noisy.api.openNativeBackupCandidate(noisy.input), e => e.message === sentinel);
  assert.equal(noisy.calls.filter(x => x === 'constants-import').length, 1);
});
test('real candidate identifies each distinguishable initialization exception', async () => {
  const cases = { directory: 'candidate_backup_directory', random: 'candidate_runtime_random',
    admission: 'candidate_development_admission', 'lock:open': 'candidate_lock_open',
    'metadata:open': 'candidate_metadata_open', 'lock:schema': 'candidate_lock_schema',
    'metadata-port': 'candidate_metadata_port', history: 'candidate_enrollment_history',
    store: 'candidate_protected_store', custody: 'candidate_custody', files: 'candidate_local_files',
    artifacts: 'candidate_artifacts_journal', journal: 'candidate_artifacts_journal',
    subscription: 'candidate_subscription' };
  for (const [inject, stage] of Object.entries(cases)) {
    const h = candidateHarness(inject);
    await assert.rejects(h.api.openNativeBackupCandidate(h.input), e => e.message === sentinel, inject);
    assert.equal(h.events.at(-1), `${stage}:exception`, inject);
    assert.equal(h.events.includes(`${stage}:completed`), false, inject);
  }
});
test('real candidate admission rejects before storage and noisy diagnostic cannot grant admission', async () => {
  const h = candidateHarness();
  await assert.rejects(h.api.openNativeBackupCandidate({ ...h.input, syntheticData: false }));
  assert.deepEqual(h.events.slice(-2), ['candidate_admission:reached', 'candidate_admission:rejected']);
  assert.deepEqual(h.calls, ['rn-import', 'rn:appstate', 'rn-exports', 'rn:platform',
    'constants-import', 'constants-default']);
  const noisy = candidateHarness('directory');
  noisy.input.privateDiagnostic = () => { throw Error(sentinel); };
  await assert.rejects(noisy.api.openNativeBackupCandidate(noisy.input), e => e.message === sentinel);
});
test('real candidate native Google opening reports guard, binding and registration outcomes', async () => {
  const h = candidateHarness();
  const candidate = await h.api.openNativeBackupCandidate(h.input);
  await candidate.createNativeGoogleDrive();
  assert.deepEqual(h.events.slice(-8), [
    'native_google_module_import:reached', 'native_google_module_import:completed',
    'native_google_binding:reached', 'native_google_binding:completed',
    'native_google_recheck:reached', 'native_google_recheck:completed',
    'native_google_register:reached', 'native_google_register:completed']);
  await assert.rejects(candidate.createNativeGoogleDrive());
  assert.deepEqual(h.events.slice(-2), ['native_google_guard:reached', 'native_google_guard:rejected']);
  await candidate.close();
  const failed = candidateHarness('google-binding');
  const other = await failed.api.openNativeBackupCandidate(failed.input);
  await assert.rejects(other.createNativeGoogleDrive(), e => e.message === sentinel);
  assert.equal(failed.events.at(-1), 'native_google_binding:exception');
  await other.close();
});

function googleDevelopment(failAt) {
  const events = [], closed = [];
  const modules = {
    '../../data/backup/google-drive-authorization': {},
    '../../data/backup/google-identity-verifier': { createGoogleIdentityVerifier() { return {}; } },
    '../../data/backup/google-drive-provider': { createGoogleDriveProvider() {
      if (failAt === 'provider') throw Error(sentinel); return {};
    }, verifyGoogleDriveAccess() {} },
    './native-google-sdk': { async loadNativeGoogleSdkBinding() {
      if (failAt === 'sdk-throw') throw Error(sentinel);
      if (failAt === 'sdk-null') return null;
      return { client: {}, native: {}, http: {}, keys() {}, verifySignature() {},
        close() { closed.push(true); } };
    } },
    'expo-crypto': { getRandomBytesAsync() {} },
  };
  const api = load('src/platform/backup/native-google-development.ts', modules);
  const input = { admission: {}, assertWindow() {}, createCloud() {},
    createAuthorization() { if (failAt === 'authorization') throw Error(sentinel); return {}; },
    privateDiagnostic(stage, outcome) { events.push(`${stage}:${outcome}`); } };
  return { api, input, events, closed };
}
test('real Google assembly distinguishes binding rejection, authorization and provider failures', async () => {
  for (const [inject, final] of [['sdk-null', 'google_sdk_binding:rejected'],
    ['sdk-throw', 'google_sdk_binding:exception'], ['authorization', 'google_authorization:exception'],
    ['provider', 'google_provider:exception']]) {
    const h = googleDevelopment(inject);
    await assert.rejects(h.api.openNativeGoogleDriveDevelopment(h.input), inject);
    assert.equal(h.events.at(-1), final, inject);
    assert.equal(h.closed.length, inject === 'authorization' || inject === 'provider' ? 1 : 0);
  }
  const success = googleDevelopment();
  await success.api.openNativeGoogleDriveDevelopment(success.input);
  assert.equal(success.events.at(-1), 'google_interface:completed');
});

function sdkHarness(options = {}) {
  const events = [];
  const facts = { version: 1, development: true, platform: 'android', applicationId: 'com.tanik',
    nativeClientId: 'synthetic.apps.googleusercontent.com', audience: 'synthetic.apps.googleusercontent.com' };
  const sdk = { facts() { if (options.factsThrows) throw Error(sentinel); return options.badFacts ? null : facts; },
    epoch() { if (options.epochThrows) throw Error(sentinel); return 0; },
    cancelAttempt() {}, currentAccount() {}, authenticate() {}, authorize() {}, signOut() {},
    revokeAccess() {}, invalidate() {}, request() {}, cancel() {}, verifyRSA() {} };
  if (options.missingMethod) delete sdk.verifyRSA;
  const modules = {
    '../../../config/expo-project.json': { androidPackage: 'com.tanik', iosBundleIdentifier: 'com.tanik.ios' },
    '../../data/backup/development-admission': { requireBackupDevelopment() {
      if (options.admissionThrows) throw Error(sentinel);
    } },
    '../../data/backup/google-drive-authorization': { GOOGLE_DRIVE_APPDATA_SCOPE: 'synthetic-scope' },
    '../../data/backup/byte-bounds': { fitsUtf8() { return true; } },
    './google-rsa-key': { googleRsaPublicKey() { return new Uint8Array(0); } },
    'react-native': { Platform: { OS: 'android' }, AppState: { currentState: 'active',
      addEventListener() { if (options.subscriptionThrows) throw Error(sentinel); return { remove() {} }; } } },
    'expo-constants': { __esModule: true, default: { executionEnvironment: options.go ? 'storeClient' : 'bare' } },
    'expo': { requireOptionalNativeModule() { return options.noModule ? null : sdk; } },
  };
  const api = load('src/platform/backup/native-google-sdk.ts', modules);
  const diagnostic = (stage, outcome) => { events.push(`${stage}:${outcome}`); };
  return { api, sdk, diagnostic, events };
}
test('real SDK loader distinguishes platform, module, facts, method, epoch and subscription boundaries', async () => {
  for (const [options, final] of [
    [{ go: true }, 'sdk_platform_gate:rejected'],
    [{ noModule: true }, 'sdk_module_resolve:rejected'],
    [{ factsThrows: true }, 'sdk_capability_binding:exception'],
    [{ badFacts: true }, 'sdk_capability_binding:exception'],
    [{ missingMethod: true }, 'sdk_capability_binding:exception'],
    [{ epochThrows: true }, 'sdk_capability_binding:exception'],
    [{ subscriptionThrows: true }, 'sdk_appstate_subscription:exception'],
  ]) {
    const h = sdkHarness(options);
    assert.equal(await h.api.loadNativeGoogleSdkBinding({}, () => {}, h.diagnostic), null);
    assert.equal(h.events.at(-1), final);
    if (options.factsThrows) assert.ok(h.events.includes('sdk_native_facts:exception'));
    if (options.badFacts) assert.ok(h.events.includes('sdk_native_facts:rejected'));
    if (options.missingMethod) assert.ok(h.events.includes('sdk_native_methods:rejected'));
    if (options.epochThrows) assert.ok(h.events.includes('sdk_initial_epoch:exception'));
  }
  const success = sdkHarness();
  assert.ok(await success.api.loadNativeGoogleSdkBinding({}, () => {}, success.diagnostic));
  assert.equal(success.events.at(-1), 'sdk_appstate_subscription:completed');
});
test('real SDK admission failure stays fail-closed and diagnostic failure stays inert', async () => {
  const denied = sdkHarness({ admissionThrows: true });
  await assert.rejects(denied.api.loadNativeGoogleSdkBinding({}, () => {}, denied.diagnostic),
    e => e.message === sentinel);
  assert.equal(denied.events.at(-1), 'sdk_admission:exception');
  const noisy = sdkHarness({ badFacts: true });
  assert.equal(await noisy.api.loadNativeGoogleSdkBinding({}, () => {}, () => { throw Error(sentinel); }), null);
});
