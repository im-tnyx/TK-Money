import assert from 'node:assert/strict';
import test from 'node:test';

import { APP_FONT_KEY, readFontPreference, writeFontPreference } from '../../src/data/preferences/font-preference';
import { createFontLoadManager, initialFontLoadState, shouldDismissNativeSplash, shouldEnterApp, withStartupTimeout } from '../../src/shared/theme/font-load-state';

const flush = async () => { await new Promise<void>((resolve) => setImmediate(resolve)); };

test('font preference hydrates and persists; missing and invalid values select System', async () => {
  let value: string | null = null;
  const keys: string[] = [];
  const storage = {
    getItem: async (key: string) => { keys.push(key); return value; },
    setItem: async (key: string, next: string) => { keys.push(key); value = next; },
  };
  assert.equal(await readFontPreference(storage), 'system');
  value = 'invalid';
  assert.equal(await readFontPreference(storage), 'system');
  for (const legacy of ['manrope', 'comfortaa']) {
    value = legacy;
    assert.equal(await readFontPreference(storage), 'nunito');
    assert.equal(value, legacy); // Read compatibility does not write during startup.
  }
  await writeFontPreference(storage, 'nunito');
  assert.equal(await readFontPreference(storage), 'nunito');
  assert.deepEqual(keys, Array(6).fill(APP_FONT_KEY));
});

test('storage failures never publish an unpersisted font', async () => {
  const failedRead = { getItem: async () => { throw Error('read failed'); }, setItem: async () => {} };
  await assert.rejects(readFontPreference(failedRead), /read failed/);
  let saved = 'inter';
  const failedWrite = {
    getItem: async () => saved,
    setItem: async () => { throw Error('write failed'); },
  };
  await assert.rejects(writeFontPreference(failedWrite, 'nunito'), /write failed/);
  assert.equal(await readFontPreference(failedWrite), 'inter');
  const retry = { ...failedWrite, setItem: async (_key: string, value: string) => { saved = value; } };
  await writeFontPreference(retry, 'nunito');
  assert.equal(await readFontPreference(retry), 'nunito');
});

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

test('cold startup loads only the saved family, and hydration never writes storage', async () => {
  const calls: string[] = [];
  const writes: string[] = [];
  const pending = deferred();
  const manager = createFontLoadManager(
    async (font) => { calls.push(font); await pending.promise; },
    async (font) => { writes.push(font); }, () => {},
  );
  assert.deepEqual(manager.getState(), initialFontLoadState);
  const startup = manager.hydrate('inter');
  manager.preload(); // Even an early preload signal must not expand cold startup.
  await flush();
  assert.deepEqual(calls, ['inter']);
  assert.equal(manager.getState().persistedFont, 'inter');
  assert.equal(manager.getState().resolvedFont, 'system');
  assert.equal(manager.getState().fontLoadStatus, 'loading');
  pending.resolve();
  await startup;
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.equal(manager.getState().fontLoadStatus, 'ready');
  assert.deepEqual(writes, []);
});

test('System cold startup loads nothing, and preloading caches without selecting or writing', async () => {
  const calls: string[] = [];
  const writes: string[] = [];
  const manager = createFontLoadManager(async (font) => { calls.push(font); }, async (font) => { writes.push(font); }, () => {});
  await manager.hydrate('system');
  assert.deepEqual(calls, []);
  manager.preload();
  manager.preload();
  await flush();
  assert.deepEqual(calls, ['inter', 'nunito']);
  assert.deepEqual(manager.getState().loadedFonts, ['system', 'inter', 'nunito']);
  assert.equal(manager.getState().requestedFont, 'system');
  assert.equal(manager.getState().resolvedFont, 'system');
  assert.equal(manager.getState().fontLoadStatus, 'ready');
  assert.deepEqual(writes, []);
  await manager.select('nunito');
  await manager.select('system');
  await manager.select('nunito');
  assert.deepEqual(calls, ['inter', 'nunito']);
  assert.deepEqual(writes, ['nunito', 'system', 'nunito']);
  assert.equal(manager.getState().resolvedFont, 'nunito');
});

test('uncached selection retains the applied font until both load and storage complete', async () => {
  const native = deferred();
  const storage = deferred();
  const writes: string[] = [];
  const applied: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { if (font === 'nunito') await native.promise; },
    async (font) => { writes.push(font); await storage.promise; },
    (state) => { if (applied.at(-1) !== state.resolvedFont) applied.push(state.resolvedFont); },
  );
  await manager.hydrate('inter');
  const selection = manager.select('nunito');
  assert.equal(manager.getState().requestedFont, 'nunito');
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.equal(manager.getState().persistedFont, 'inter');
  assert.deepEqual(writes, []);
  native.resolve();
  await flush();
  assert.deepEqual(writes, ['nunito']);
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.equal(manager.getState().persistedFont, 'inter');
  assert.equal(manager.getState().fontLoadStatus, 'loading');
  storage.resolve();
  await selection;
  assert.equal(manager.getState().persistedFont, 'nunito');
  assert.equal(manager.getState().resolvedFont, 'nunito');
  assert.equal(manager.getState().fontLoadStatus, 'ready');
  assert.deepEqual(applied, ['system', 'inter', 'nunito']);
});

test('preload and selection share one in-flight native load', async () => {
  const pending = deferred();
  const calls: string[] = [];
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { calls.push(font); if (font === 'nunito') await pending.promise; },
    async (font) => { writes.push(font); }, () => {},
  );
  await manager.hydrate('inter');
  manager.preload();
  const selected = manager.select('nunito');
  await manager.select('nunito');
  manager.preload();
  await flush();
  assert.deepEqual(calls, ['inter', 'nunito']);
  assert.equal(manager.getState().resolvedFont, 'inter');
  pending.resolve();
  await selected;
  assert.deepEqual(writes, ['nunito']);
  assert.equal(manager.getState().resolvedFont, 'nunito');
});

test('background preload failure is silent and a later explicit selection can retry', async () => {
  let attempts = 0;
  const manager = createFontLoadManager(
    async (font) => { if (font === 'nunito' && ++attempts === 1) throw Error('unavailable'); },
    async () => {}, () => {},
  );
  await manager.hydrate('inter');
  manager.preload();
  await flush();
  assert.equal(manager.getState().fontLoadStatus, 'ready');
  assert.equal(manager.getState().failure, null);
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.equal(manager.isLoaded('nunito'), false);
  await manager.select('nunito');
  assert.equal(attempts, 2);
  assert.equal(manager.getState().resolvedFont, 'nunito');
});

test('runtime load failure retains applied and persisted fonts, and retry applies once', async () => {
  let fail = true;
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { if (font === 'nunito' && fail) throw Error('font unavailable'); },
    async (font) => { writes.push(font); }, () => {},
  );
  await manager.hydrate('inter');
  await manager.select('nunito');
  assert.equal(manager.getState().requestedFont, 'nunito');
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.equal(manager.getState().persistedFont, 'inter');
  assert.equal(manager.getState().failure, 'load');
  assert.equal(manager.getState().fontLoadStatus, 'error');
  assert.deepEqual(writes, []);
  fail = false;
  const retry = manager.retry();
  assert.equal(manager.getState().failure, 'load'); // Keep the existing retry row stable.
  await retry;
  assert.equal(manager.getState().resolvedFont, 'nunito');
  assert.equal(manager.getState().failure, null);
  assert.deepEqual(writes, ['nunito']);
});

test('cached font save rejection keeps the current family; retry does not reload', async () => {
  const calls: string[] = [];
  let fail = true;
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { calls.push(font); },
    async (font) => { writes.push(font); if (fail) throw Error('storage unavailable'); }, () => {},
  );
  await manager.hydrate('inter');
  manager.preload();
  await flush();
  await manager.select('nunito');
  assert.equal(manager.getState().failure, 'save');
  assert.equal(manager.getState().fontLoadStatus, 'error');
  assert.equal(manager.getState().persistedFont, 'inter');
  assert.equal(manager.getState().resolvedFont, 'inter');
  fail = false;
  await manager.retry();
  assert.deepEqual(calls, ['inter', 'nunito']);
  assert.deepEqual(writes, ['nunito', 'nunito']);
  assert.equal(manager.getState().resolvedFont, 'nunito');
  assert.equal(manager.getState().persistedFont, 'nunito');
});

test('rapid selections suppress stale loads before a preference write begins', async () => {
  const pending = deferred();
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { if (font === 'nunito') await pending.promise; },
    async (font) => { writes.push(font); }, () => {},
  );
  await manager.hydrate('inter');
  const stale = manager.select('nunito');
  await flush();
  await manager.select('system');
  pending.resolve();
  await stale;
  assert.equal(manager.getState().resolvedFont, 'system');
  assert.equal(manager.getState().requestedFont, 'system');
  assert.equal(manager.getState().persistedFont, 'system');
  assert.ok(manager.isLoaded('nunito'));
  assert.deepEqual(writes, ['system']);
});

test('tapping the applied font cancels an uncommitted request without rewriting storage', async () => {
  const pending = deferred();
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { if (font === 'nunito') await pending.promise; },
    async (font) => { writes.push(font); }, () => {},
  );
  await manager.hydrate('inter');
  const stale = manager.select('nunito');
  await manager.select('inter');
  pending.resolve();
  await stale;
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.equal(manager.getState().requestedFont, 'inter');
  assert.equal(manager.getState().fontLoadStatus, 'ready');
  assert.deepEqual(writes, []);
});

test('an active native storage write preserves first-write semantics', async () => {
  const storage = deferred();
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async () => {}, async (font) => { writes.push(font); await storage.promise; }, () => {},
  );
  await manager.hydrate('inter');
  manager.preload();
  await flush();
  const first = manager.select('nunito');
  await manager.select('system');
  assert.deepEqual(writes, ['nunito']);
  assert.equal(manager.getState().resolvedFont, 'inter');
  storage.resolve();
  await first;
  assert.equal(manager.getState().resolvedFont, 'nunito');
  assert.equal(manager.getState().persistedFont, 'nunito');
});

test('startup timeout uses System, late native success only caches, and retry reuses the cache', async () => {
  const pending = deferred();
  let timeout: (() => void) | undefined;
  let calls = 0;
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async () => { calls += 1; await pending.promise; },
    async (font) => { writes.push(font); }, () => {}, 5000,
    (callback) => { timeout = callback; return () => { timeout = undefined; }; },
  );
  const startup = manager.hydrate('nunito');
  assert.equal(shouldEnterApp(true, true, manager.getState().fontLoadStatus), false);
  await flush();
  timeout?.();
  await startup;
  assert.equal(manager.getState().resolvedFont, 'system');
  assert.equal(manager.getState().persistedFont, 'nunito');
  assert.equal(manager.getState().fontLoadStatus, 'error');
  assert.equal(shouldEnterApp(true, true, manager.getState().fontLoadStatus), true);
  pending.resolve();
  await flush();
  assert.ok(manager.isLoaded('nunito'));
  assert.equal(manager.getState().resolvedFont, 'system');
  assert.equal(manager.getState().fontLoadStatus, 'error');
  await manager.retry();
  assert.equal(manager.getState().resolvedFont, 'nunito');
  assert.equal(calls, 1);
  assert.deepEqual(writes, []);
});

test('runtime timeout retains the applied font and retries join a still-running native load', async () => {
  const pending = deferred();
  let timeout: (() => void) | undefined;
  const calls: string[] = [];
  const writes: string[] = [];
  const manager = createFontLoadManager(
    async (font) => { calls.push(font); if (font === 'nunito') await pending.promise; },
    async (font) => { writes.push(font); }, () => {}, 5000,
    (callback) => { timeout = callback; return () => { timeout = undefined; }; },
  );
  await manager.hydrate('inter');
  const selection = manager.select('nunito');
  await flush();
  timeout?.();
  await selection;
  assert.equal(manager.getState().fontLoadStatus, 'error');
  assert.equal(manager.getState().resolvedFont, 'inter');
  assert.deepEqual(writes, []);
  const retry = manager.retry();
  await flush();
  assert.deepEqual(calls, ['inter', 'nunito']);
  pending.resolve();
  await retry;
  assert.equal(manager.getState().resolvedFont, 'nunito');
  assert.deepEqual(writes, ['nunito']);
});

test('native splash and in-app launch have separate bounded readiness', () => {
  assert.equal(shouldDismissNativeSplash(false), false);
  assert.equal(shouldDismissNativeSplash(true), true);
  assert.equal(shouldEnterApp(false, true, 'ready'), false);
  assert.equal(shouldEnterApp(true, false, 'ready'), false);
  assert.equal(shouldEnterApp(true, true, 'loading'), false);
  assert.equal(shouldEnterApp(true, true, 'ready'), true);
  assert.equal(shouldEnterApp(true, true, 'error'), true);
});

test('slow theme hydration falls back after a bounded timeout without late overwrites', async () => {
  let resolveRead: (value: string) => void = () => {};
  let triggerTimeout: () => void = () => {};
  const read = new Promise<string>((resolve) => { resolveRead = resolve; });
  const hydration = withStartupTimeout(read, 5000, (callback) => {
    triggerTimeout = callback;
    return () => {};
  });
  triggerTimeout();
  assert.equal(await hydration, null);
  resolveRead('inter');
  await flush();
  assert.equal(await hydration, null);
  assert.equal(await withStartupTimeout(Promise.resolve('nunito')), 'nunito');
});
