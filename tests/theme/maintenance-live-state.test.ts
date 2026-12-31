import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { createCurrencyController } from '../../src/shared/currency/currency-controller';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createCustomGroupController, defaultCustomGroups } from '../../src/shared/account-groups/custom-account-groups';
import { createFontLoadManager } from '../../src/shared/theme/font-load-state';
const deferred = <T>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
const oldCurrency = JSON.stringify({ ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['EUR'], mainDisplay: {position:'end',decimalDigits:3,grouping:'indian'} });
const oldGroups = JSON.stringify({version:1,nextId:2,groups:[{id:'custom-1',name:'TerminalQAGroup'}]});

function themeHarness(read: () => Promise<string>, write: () => Promise<void> = async () => {}) {
  const code = ts.transpileModule(readFileSync('src/shared/theme/theme-provider.tsx', 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const slots: { current: unknown }[] = [];
  const effects: (() => void)[] = [];
  let cursor = 0;
  const ref = (initial: unknown) => slots[cursor++] ?? (slots[cursor - 1] = { current: initial });
  const fixtures: Record<string, unknown> = {
    react: {
      createContext: () => ({ Provider: Symbol() }),
      useCallback: (call: unknown) => call,
      useEffect: (effect: () => void) => { if (!ref(false).current) { slots[cursor - 1].current = true; effects.push(effect); } },
      useMemo: (build: () => unknown) => build(),
      useRef: ref,
      useState: (initial: unknown) => { const slot = ref(initial); return [slot.current, (value: unknown) => { slot.current = value; }]; },
    },
    'react/jsx-runtime': { jsx: (_tag: unknown, props: unknown) => props },
    'expo-font': {},
    'react-native': { Platform: { OS: 'android' }, useColorScheme: () => 'light' },
    '../../data/preferences/theme-preference': { themePreference: {
      read, write, readSurfaceStyle: async () => 'solid', readAccentColor: async () => 'green', readFont: async () => 'system',
    } },
    '../../platform/use-surface-blur': { useSurfaceBlur: () => 'none' },
    './accent-color': { defaultAccentColor: 'green' },
    './font-load-state': { createFontLoadManager, initialFontLoadState: { loadedFonts: [] },
      withStartupTimeout: (pending: Promise<unknown>) => pending },
    './surface-style': { resolveSurfaceStyle: (value: string) => value },
    './theme-mode': { resolveThemeMode: (value: string) => value },
    './tokens': { resolveThemeColors: () => ({}) },
    './app-font': {}, './font-sources': {}, './native-font-registration': {}, './font-license-notices': {},
  };
  type View = { mode: string; isReady: boolean; reloadAfterMaintenance(): Promise<void>; setMode(mode: string): Promise<void> };
  const exports = {} as { ThemeProvider(input: { children: null }): { value: View } };
  runInNewContext(code, { exports, require: (name: string) => {
    if (!(name in fixtures)) throw Error('Unexpected theme import: ' + name);
    return fixtures[name];
  } });
  return {
    view() { cursor = 0; return exports.ThemeProvider({ children: null }).value; },
    mount() { effects.splice(0).forEach(effect => effect()); },
  };
}

test('theme keeps pending startup hydration after maintenance read rejection', async () => {
  const startup = deferred<string>();
  let reads = 0;
  const h = themeHarness(() => ++reads === 1 ? startup.promise : Promise.reject(Error('synthetic read failure')));
  h.view(); h.mount();
  await assert.rejects(h.view().reloadAfterMaintenance(), /synthetic read failure/);
  startup.resolve('dark');
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(h.view().mode, 'dark');
  assert.equal(h.view().isReady, true);
});

test('successful theme reload supersedes a late initial read and sets readiness', async () => {
  const startup = deferred<string>();
  let reads = 0;
  const h = themeHarness(() => ++reads === 1 ? startup.promise : Promise.resolve('light'));
  h.view(); h.mount();
  await h.view().reloadAfterMaintenance();
  assert.equal(h.view().isReady, true);
  startup.resolve('dark');
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(h.view().mode, 'light');
});

test('theme reload rejects a write already pending or started during reads', async () => {
  const refresh = deferred<string>(), write = deferred<void>();
  let reads = 0;
  const h = themeHarness(() => ++reads === 1 ? Promise.resolve('light') : refresh.promise, () => write.promise);
  h.view(); h.mount();
  await new Promise<void>(resolve => setImmediate(resolve));
  const refreshTask = h.view().reloadAfterMaintenance();
  const writeTask = h.view().setMode('dark');
  await assert.rejects(h.view().reloadAfterMaintenance(), /Theme write still pending/);
  assert.equal(reads, 2);
  refresh.resolve('system');
  await assert.rejects(refreshTask, /Theme write still pending/);
  write.resolve(); await writeTask;
  assert.equal(h.view().mode, 'dark');
  assert.equal(h.view().isReady, true);
});

test('theme reload cannot publish a stale read after a newer write finishes', async () => {
  const refresh = deferred<string>();
  let reads = 0;
  const h = themeHarness(() => ++reads === 1 ? Promise.resolve('light') : refresh.promise);
  h.view(); h.mount();
  await new Promise<void>(resolve => setImmediate(resolve));
  const refreshTask = h.view().reloadAfterMaintenance();
  await h.view().setMode('dark');
  refresh.resolve('system');
  await assert.rejects(refreshTask, /Theme write superseded reload/);
  assert.equal(h.view().mode, 'dark');
});
for (const kind of ['currency', 'groups'] as const) {
  function setup(read: () => Promise<string | null>, write = async () => {}) {
    return kind === 'currency' ? createCurrencyController({read,write}) : createCustomGroupController({read,write},[]);
  }
  const old = kind === 'currency' ? oldCurrency : oldGroups;
  const canonical = kind === 'currency' ? defaultCurrencyPreferences() : defaultCustomGroups();
  test(`${kind}: initialized controller publishes authoritative defaults without writing`, async () => {
    let raw: string|null=old, writes=0, signals=0;
    const controller=setup(async()=>raw,async()=>{writes++});
    await controller.hydrate(); controller.subscribe(()=>signals++);
    raw=null; await controller.reloadAfterMaintenance();
    assert.deepEqual(controller.getSnapshot().preferences,canonical); assert.ok(signals>0); assert.equal(writes,0);
    await controller.reloadAfterMaintenance(); assert.deepEqual(controller.getSnapshot().preferences,canonical);
  });
  test(`${kind}: late startup read cannot overwrite a maintenance reload`,async()=>{
    const pending=deferred<string|null>(); let reads=0;
    const controller=setup(()=> ++reads===1?pending.promise:Promise.resolve(null));
    const startup=controller.hydrate(); await controller.reloadAfterMaintenance();
    pending.resolve(old); await startup;
    assert.deepEqual(controller.getSnapshot().preferences,canonical); assert.equal(controller.getSnapshot().isReady,true);
  });
  test(`${kind}: refresh failure rejects and later synchronization alone recovers`,async()=>{
    let fail=false;
    const controller=setup(async()=>{if(fail)throw Error('synthetic read failure');return null});
    await controller.hydrate();fail=true;
    await assert.rejects(controller.reloadAfterMaintenance());assert.equal(controller.getSnapshot().isReady,false);
    fail=false;await controller.reloadAfterMaintenance();assert.deepEqual(controller.getSnapshot().preferences,canonical);
  });
}
test('initialized font reload publishes System and never persists a replacement preference',async()=>{
 let writes=0;const f=createFontLoadManager(async()=>{},async()=>{writes++},()=>{});
 await f.hydrate('nunito');await f.reloadAfterMaintenance('system');
 assert.equal(f.getState().resolvedFont,'system');assert.equal(f.getState().persistedFont,'system');assert.equal(writes,0);
});
test('late pre-Reset font load cannot restore the former family',async()=>{
 const pending=deferred<void>();let writes=0;
 const f=createFontLoadManager(()=>pending.promise,async()=>{writes++},()=>{});
 const startup=f.hydrate('nunito');await f.reloadAfterMaintenance('system');pending.resolve();await startup;
 assert.equal(f.getState().resolvedFont,'system');assert.equal(writes,0);
});

test('pending currency write blocks refresh and an old editor cannot overwrite refreshed defaults',async()=>{
 const pending=deferred<void>(); let raw=oldCurrency;
 const c=createCurrencyController({read:async()=>raw,write:async p=>{await pending.promise;raw=JSON.stringify(p)}});
 await c.hydrate();const old=c.getSnapshot().preferences;
 const write=c.commit({type:'remove',code:'EUR',confirmed:true},old);
 await assert.rejects(c.reloadAfterMaintenance(),/write still pending/);
 pending.resolve();await write;raw=JSON.stringify(defaultCurrencyPreferences());await c.reloadAfterMaintenance();
 assert.equal(await c.commit({type:'remove',code:'EUR',confirmed:true},old),false);
 assert.deepEqual(c.getSnapshot().preferences,defaultCurrencyPreferences());
});
test('pending group write blocks refresh and old group editor is stale afterwards',async()=>{
 const pending=deferred<void>(); let raw=oldGroups;
 const c=createCustomGroupController({read:async()=>raw,write:async p=>{await pending.promise;raw=JSON.stringify(p)}},[]);
 await c.hydrate();const old=c.getSnapshot().preferences;
 const write=c.commit({type:'rename',id:'custom-1',name:'Renamed'},old);
 await assert.rejects(c.reloadAfterMaintenance(),/write still pending/);
 pending.resolve();await write;raw=JSON.stringify(defaultCustomGroups());await c.reloadAfterMaintenance();
 assert.equal(await c.commit({type:'rename',id:'custom-1',name:'OldEdit'},old),'stale');
 assert.deepEqual(c.getSnapshot().preferences,defaultCustomGroups());
});
