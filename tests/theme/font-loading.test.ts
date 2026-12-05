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

test('System loads no custom assets and a successful selection loads only its family', async () => {
  const calls: string[] = [];
  const manager = createFontLoadManager(async (font) => { calls.push(font); }, () => {});
  assert.deepEqual(manager.getState(), initialFontLoadState);
  manager.select('system');
  assert.deepEqual(calls, []);
  manager.select('inter');
  assert.deepEqual(manager.getState(), { requested: 'inter', resolved: 'system', status: 'loading' });
  await flush();
  assert.deepEqual(calls, ['inter']);
  assert.deepEqual(manager.getState(), { requested: 'inter', resolved: 'inter', status: 'ready' });
  manager.select('system');
  manager.select('inter');
  assert.deepEqual(calls, ['inter']);
  assert.ok(manager.isLoaded('inter'));
  assert.equal(manager.isLoaded('nunito'), false);
});

test('load failure falls back, retry recovers, and timeout cannot hold the launch forever', async () => {
  let fail = true;
  let timeout: (() => void) | undefined;
  const manager = createFontLoadManager(
    async () => { if (fail) throw Error('font unavailable'); },
    () => {},
    5000,
    (callback) => { timeout = callback; return () => { timeout = undefined; }; },
  );
  manager.select('inter');
  await flush();
  assert.deepEqual(manager.getState(), { requested: 'inter', resolved: 'system', status: 'error' });
  fail = false;
  manager.retry();
  await flush();
  assert.deepEqual(manager.getState(), { requested: 'inter', resolved: 'inter', status: 'ready' });

  const never = createFontLoadManager(async () => new Promise<void>(() => {}), () => {}, 5000, (callback) => {
    timeout = callback;
    return () => { timeout = undefined; };
  });
  never.select('nunito');
  assert.equal(shouldEnterApp(true, true, never.getState().status), false);
  timeout?.();
  await flush();
  assert.deepEqual(never.getState(), { requested: 'nunito', resolved: 'system', status: 'error' });
  assert.equal(shouldEnterApp(true, true, never.getState().status), true);
});

test('rapid selections ignore stale loads and retain one visible choice', async () => {
  const pending = new Map<string, () => void>();
  const manager = createFontLoadManager((font) => new Promise<void>((resolve) => { pending.set(font, resolve); }), () => {});
  manager.select('inter');
  await flush();
  manager.select('nunito');
  await flush();
  pending.get('inter')?.();
  await flush();
  assert.deepEqual(manager.getState(), { requested: 'nunito', resolved: 'system', status: 'loading' });
  pending.get('nunito')?.();
  await flush();
  assert.deepEqual(manager.getState(), { requested: 'nunito', resolved: 'nunito', status: 'ready' });
  assert.ok(manager.isLoaded('inter'));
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
