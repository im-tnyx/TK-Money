import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountStorageStartup, getAccountStorageStartup } from '../../src/platform/accounts/account-storage-startup';
import { createProcessExclusiveConnectionOpener, getOrCreateSyntheticComposition } from '../../src/data/sqlite/native-database';
import { getNativeV10DevelopmentOwner } from '../../src/platform/accounts/native-v10-account-candidate';
import { appStartupReady } from '../../src/platform/startup/app-startup-readiness';

test('startup construction is inert and duplicate lifecycle calls share one bounded task', async () => {
  let calls = 0, release!: (value: boolean) => void, expire!: () => void, cancelled = 0;
  const operation = new Promise<boolean>(resolve => { release = resolve; });
  const owner = { initialize() { calls++; return operation; } };
  assert.equal(getAccountStorageStartup(owner), getAccountStorageStartup(owner));
  const startup = createAccountStorageStartup(owner, 8, callback => { expire = callback; return () => { cancelled++; }; });
  assert.equal(calls, 0); assert.equal(startup.getSnapshot(), 'idle');
  const first = startup.start();
  assert.equal(startup.start(), first);
  await Promise.resolve(); assert.equal(calls, 1);
  expire(); await first;
  assert.equal(startup.getSnapshot(), 'timed-out');
  assert.equal(startup.start(), first); assert.equal(calls, 1);
  release(true);
  await operation; await new Promise(resolve => setImmediate(resolve));
  assert.equal(startup.getSnapshot(), 'settled'); assert.equal(cancelled, 1);
  assert.equal(startup.start(), first); assert.equal(calls, 1);
});

test('startup observes rejection and false results without automatic retry', async () => {
  for (const result of ['reject', 'false'] as const) {
    let calls = 0, cancelled = 0;
    const startup = createAccountStorageStartup({ async initialize() {
      calls++;
      if (result === 'reject') throw new Error('Synthetic failure');
      return false;
    } }, 8, () => () => { cancelled++; });
    await startup.start(); await startup.start();
    assert.equal(startup.getSnapshot(), 'settled'); assert.equal(calls, 1); assert.equal(cancelled, 1);
  }
});

test('root waits for Theme, Fonts, Currency and Accounts or the bounded deadline', () => {
  assert.equal(appStartupReady(true, true, true, true, false), true);
  for (let i = 0; i < 4; i++) {
    const flags = [true, true, true, true]; flags[i] = false;
    assert.equal(appStartupReady(flags[0], flags[1], flags[2], flags[3], false), false);
    assert.equal(appStartupReady(flags[0], flags[1], flags[2], flags[3], true), true);
  }
  assert.equal(appStartupReady(false, false, false, false, true), true);
});

test('Fast Refresh rejects a retained pre-atomic development owner without invoking its migration authority', () => {
  let calls = 0, opens = 0;
  const old = Object.freeze({ startupPolicy: 'empty-or-exact-v10', async initialize() { calls++; return true; } });
  getOrCreateSyntheticComposition('v10-development', () => {
    createProcessExclusiveConnectionOpener(async () => { opens++; throw new Error('Must stay inert'); },
      { owner: old, version: 'v10-development' });
    return old;
  });
  const prior = Object.getOwnPropertyDescriptor(globalThis, '__DEV__');
  Object.defineProperty(globalThis, '__DEV__', { value: true, configurable: true });
  try { assert.throws(() => getNativeV10DevelopmentOwner(), /Fully restart/); }
  finally {
    if (prior) Object.defineProperty(globalThis, '__DEV__', prior);
    else Reflect.deleteProperty(globalThis, '__DEV__');
  }
  assert.equal(calls, 0); assert.equal(opens, 0);
});
