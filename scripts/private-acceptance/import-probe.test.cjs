const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(__dirname + '/runner.ts', 'utf8');
const code = ts.transpileModule(source, { compilerOptions: {
  esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText;
const pass = 'DBR07C_IMPORT_PROBE_PASS';
const fail = 'DBR07C_IMPORT_PROBE_FAIL';
const unavailable = 'DBR07C_IMPORT_PROBE_UNAVAILABLE';
const stages = ['react_native_import', 'react_native_exports', 'expo_constants_import', 'expo_constants_default'];

function harness(options = {}) {
  let state = options.background ? 'background' : 'active';
  let platform = options.ios ? 'ios' : 'android';
  let executionEnvironment = options.go ? 'storeClient' : 'bare';
  let rnLoads = 0, constantsLoads = 0, forbiddenCalls = 0;
  const events = [], modules = [];
  const context = {
    exports: {}, __DEV__: options.dev !== false,
    process: { env: { EXPO_PUBLIC_TANIK_DBR07C_PRIVATE: options.optOut ? '0' : '1' } },
    console: { warn(value) { if (options.loggerThrows) throw Error('SYNTHETIC_SECRET'); events.push(value); } },
    require(name) {
      modules.push(name);
      if (name === 'react-native') {
        rnLoads++;
        if (rnLoads > 1 && options.rnImportFails) throw Error('SYNTHETIC_SECRET');
        if (rnLoads > 1 && options.rnExportFails) return { __esModule: true,
          get AppState() { throw Error('SYNTHETIC_SECRET'); }, Platform: { OS: 'android' } };
        return { __esModule: true, AppState: { get currentState() { return state; } },
          Platform: { get OS() { return platform; } } };
      }
      if (name === 'expo-constants') {
        constantsLoads++;
        if (constantsLoads > 1 && options.constantsImportFails) throw Error('SYNTHETIC_SECRET');
        if (constantsLoads > 1 && options.defaultFails) return { __esModule: true,
          get default() { throw Error('SYNTHETIC_SECRET'); } };
        return { __esModule: true, default: { get executionEnvironment() { return executionEnvironment; } } };
      }
      if (name === './credential-host') return { PrivateCredentialHost() {},
        claimPrivateCredentialOwner() { forbiddenCalls++; throw Error('OWNER_LEASE_CALLED'); } };
      if (name === 'expo-modules-core') return { requireNativeModule() { forbiddenCalls++; throw Error('NATIVE_CALLED'); } };
      if (name.endsWith('native-google-acceptance')) return { openGoogleDriveAcceptance() {
        forbiddenCalls++; throw Error('CONTROLLER_CALLED'); } };
      if (name.includes('v10-') || name.includes('account-storage-startup')) return new Proxy({}, {
        get() { forbiddenCalls++; throw Error('ACCOUNT_CALLED'); },
      });
      throw Error('Unexpected mock import');
    },
  };
  vm.runInNewContext(code, context);
  context.exports.registerPrivateAcceptance();
  return { api: context.__TK_DBR07C_PRIVATE__, events, modules,
    counts: () => ({ rnLoads, constantsLoads, forbiddenCalls }), setState: next => { state = next; },
    setPlatform: next => { platform = next; }, setEnvironment: next => { executionEnvironment = next; },
    setFlag: next => { context.process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE = next; },
    setDev: next => { context.__DEV__ = next; } };
}
const receipt = (stage, outcome) => `DBR07C_IMPORT_PROBE_STAGE=${stage}:${outcome}`;
const completed = stages.flatMap(stage => [receipt(stage, 'reached'), receipt(stage, 'completed')]);

test('private registration and normal/production startup exclusion', () => {
  for (const options of [{ dev: false }, { optOut: true }, { go: true }, { ios: true }]) {
    const h = harness(options);
    assert.equal(h.api, undefined);
    assert.deepEqual(h.events, []);
  }
  const entry = fs.readFileSync(__dirname + '/entry.js', 'utf8');
  assert.match(entry, /__DEV__ && process\.env\.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE === '1'/);
  assert.match(entry, /require\('expo-router\/entry'\)/);
});
test('successful probe is ordered, fixed, one-shot and leaves owner paths untouched', async () => {
  const h = harness();
  assert.equal(Object.isFrozen(h.api), true);
  assert.equal(await h.api.probeRuntimeImports(), pass);
  assert.deepEqual(h.events, completed);
  assert.deepEqual(h.counts(), { rnLoads: 2, constantsLoads: 2, forbiddenCalls: 0 });
  assert.equal(await h.api.probeRuntimeImports(), unavailable);
  assert.deepEqual(h.events, completed);
  assert.equal(h.counts().forbiddenCalls, 0);
});
test('invocation rechecks Android, foreground, private flag and non-Expo-Go', async () => {
  for (const invalidate of [h => h.setState('background'), h => h.setPlatform('ios'),
    h => h.setEnvironment('storeClient'), h => h.setFlag('0'), h => h.setDev(false)]) {
    const h = harness(); invalidate(h);
    assert.equal(await h.api.probeRuntimeImports(), unavailable);
    assert.deepEqual(h.events, []);
    assert.equal(h.counts().rnLoads, 1);
    assert.equal(h.counts().constantsLoads, 1);
  }
});
test('React Native import failure stops before export and Constants stages', async () => {
  const h = harness({ rnImportFails: true });
  assert.equal(await h.api.probeRuntimeImports(), fail);
  assert.deepEqual(h.events, [receipt('react_native_import', 'reached'), receipt('react_native_import', 'exception')]);
  assert.equal(h.counts().constantsLoads, 1);
  assert.equal(await h.api.probeRuntimeImports(), unavailable);
});
test('React Native export access failure is separate from import failure', async () => {
  const h = harness({ rnExportFails: true });
  assert.equal(await h.api.probeRuntimeImports(), fail);
  assert.deepEqual(h.events, [receipt('react_native_import', 'reached'), receipt('react_native_import', 'completed'),
    receipt('react_native_exports', 'reached'), receipt('react_native_exports', 'exception')]);
  assert.equal(h.counts().constantsLoads, 1);
});
test('Expo Constants import failure stops before default access', async () => {
  const h = harness({ constantsImportFails: true });
  assert.equal(await h.api.probeRuntimeImports(), fail);
  assert.deepEqual(h.events, completed.slice(0, 4).concat(receipt('expo_constants_import', 'reached'),
    receipt('expo_constants_import', 'exception')));
  assert.equal(await h.api.probeRuntimeImports(), unavailable);
});
test('Expo Constants default access failure has its own fixed boundary', async () => {
  const h = harness({ defaultFails: true });
  assert.equal(await h.api.probeRuntimeImports(), fail);
  assert.deepEqual(h.events, completed.slice(0, 6).concat(receipt('expo_constants_default', 'reached'),
    receipt('expo_constants_default', 'exception')));
});
test('concurrent call cannot overlap and probe does not consume open guard', async () => {
  const h = harness();
  const first = h.api.probeRuntimeImports();
  assert.equal(await h.api.probeRuntimeImports(), unavailable);
  assert.equal(await first, pass);
  assert.equal(h.counts().forbiddenCalls, 0);
  // Probe never reached the native facts or controller paths owned by open().
  assert.equal(h.modules.filter(x => x === 'expo-modules-core').length, 1);
});
test('logger failure cannot alter operation result or leak synthetic errors', async () => {
  const h = harness({ loggerThrows: true });
  assert.equal(await h.api.probeRuntimeImports(), pass);
  assert.deepEqual(h.events, []);
  assert.equal(await h.api.probeRuntimeImports(), unavailable);
  assert.equal(h.counts().forbiddenCalls, 0);
});
