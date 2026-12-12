import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createNativeSqliteDatabase, createProcessExclusiveConnectionOpener as createOwnedOpener,
  retireIsolatedSyntheticV3ForRestart } from '../../src/data/sqlite/native-database';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver } from '../../src/data/sqlite/database';
import { getNativeV10AccountCandidate } from '../../src/platform/accounts/native-v10-account-candidate';
import { getNativeSyntheticAccountsOwner } from '../../src/platform/accounts/synthetic-accounts-owner';

test('native factory construction and unopened close do not require the native runtime', async () => {
  const database = createNativeSqliteDatabase({ name: 'fixture.db', directory: '/fixture' });
  await database.close();
  await database.close();
});

test('native factory validates explicit location before any native open', () => {
  for (const name of ['', ' ', '..', '../fixture.db', ':memory:', 'a\\b', 'a\0b']) {
    assert.throws(() => createNativeSqliteDatabase({ name, directory: '/fixture' }), /Invalid SQLite location/);
  }
  assert.throws(() => createNativeSqliteDatabase({ name: 'fixture.db', directory: '' }), /Invalid SQLite location/);
  assert.throws(() => createNativeSqliteDatabase({ name: 'tk-money-c1i-synthetic-cash-v2.db', directory: '/fixture' }), unusable);
  assert.throws(() => createNativeSqliteDatabase({ name: 'tk-money-development-accounts-v10.db', directory: '/fixture' }), unusable);
});

const unusable = (error: unknown) => error instanceof SqliteFoundationError && error.code === 'unusable';

// Use the CommonJS cache rather than query-suffixed ESM namespace wrappers.
// Restore the caller's cache entry so other tests retain their original imports.
const requireFromRoot = createRequire(resolve(process.cwd(), 'package.json'));
function reevaluate<T>(specifier: string): T {
  const filename = requireFromRoot.resolve(specifier);
  const previous = requireFromRoot.cache[filename];
  delete requireFromRoot.cache[filename];
  try { return requireFromRoot(filename) as T; }
  finally {
    if (previous) requireFromRoot.cache[filename] = previous;
    else delete requireFromRoot.cache[filename];
  }
}

// Each child has an independent process registry. Reload only the target module
// within that process; all evaluations must still share the same global registry.
function executeOwnershipFixture(body: string) {
  return execFileSync(process.execPath, ['--require', 'tsx/cjs', '--input-type=commonjs', '-e',
    `
      const assert = require('node:assert/strict');
      const reevaluate = specifier => {
        const filename = require.resolve(specifier);
        delete require.cache[filename];
        return require(filename);
      };
      globalThis.__DEV__ = true;
      (async () => { ${body} })().catch(error => { console.error(error); process.exitCode = 1; });
    `], { cwd: process.cwd(), encoding: 'utf8' });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function fakeDriver(close: () => Promise<void> = async () => {}): SqliteDriver {
  return {
    exec: async () => {}, first: async () => null, all: async () => [],
    run: async () => ({ changes: 0 }), close,
  };
}
function createProcessExclusiveConnectionOpener(
  raw: () => Promise<SqliteDriver>, options: { runtime: object; version?: 'v3' | 'v10'; owner?: object },
) {
  return createOwnedOpener(raw, { ...options, version: options.version ?? 'v3', owner: options.owner ?? {} });
}

test('reserved native opener excludes a second owner during open and releases only after close', async () => {
  const opening = deferred<SqliteDriver>();
  const closing = deferred<void>();
  let opens = 0;
  const open = createProcessExclusiveConnectionOpener(async () => {
    opens++;
    return opens === 1 ? opening.promise : fakeDriver();
  }, { runtime: {} });
  const first = open();
  await assert.rejects(open(), unusable);
  assert.equal(opens, 1);
  opening.resolve(fakeDriver(() => closing.promise));
  const driver = await first;
  const pendingClose = driver.close();
  await assert.rejects(open(), unusable);
  await assert.rejects(driver.exec('SELECT 1'), unusable);
  closing.resolve();
  await pendingClose;
  await driver.close();
  const next = await open();
  assert.equal(opens, 2);
  await next.close();
});

test('one composition owns sequential checkpoint leases after the first close', async () => {
  const runtime = {}, ownerA = {}, ownerB = {};
  let opens = 0, active = 0, peak = 0;
  const a = createOwnedOpener(async () => {
    opens++; active++; peak = Math.max(peak, active);
    return fakeDriver(async () => { active--; });
  }, { runtime, version: 'v10', owner: ownerA });
  assert.throws(() => createOwnedOpener(async () => fakeDriver(), { runtime, version: 'v10', owner: ownerB }), unusable);
  const first = await a();
  await first.close();
  assert.equal(active, 0);
  assert.throws(() => createOwnedOpener(async () => fakeDriver(), { runtime, version: 'v10', owner: ownerB }), unusable);
  const next = await a();
  await assert.rejects(first.run('UPDATE stale', []), unusable);
  await next.close();
  assert.equal(opens, 2);
  assert.equal(peak, 1);
});

test('uncertain native open and failed close retain the process reservation', async () => {
  let opens = 0;
  const uncertainOpen = createProcessExclusiveConnectionOpener(async () => {
    opens++;
    throw new Error('native open outcome unknown');
  }, { runtime: {} });
  await assert.rejects(uncertainOpen(), unusable);
  await assert.rejects(uncertainOpen(), unusable);
  assert.equal(opens, 1);

  let closeCalls = 0;
  const failedClose = createProcessExclusiveConnectionOpener(async () => fakeDriver(async () => {
    closeCalls++;
    throw new Error('native close outcome unknown');
  }), { runtime: {} });
  const driver = await failedClose();
  await assert.rejects(driver.close(), unusable);
  await assert.rejects(driver.close(), unusable);
  await assert.rejects(failedClose(), unusable);
  assert.equal(closeCalls, 1);
});

test('failed rollback keeps the reserved file blocked even after native close succeeds', async () => {
  let opens = 0;
  const open = createProcessExclusiveConnectionOpener(async () => {
    opens++;
    return { ...fakeDriver(), exec: async (sql: string) => {
      if (sql === 'ROLLBACK') throw new Error('rollback outcome unknown');
    } };
  }, { runtime: {} });
  const driver = await open();
  await assert.rejects(driver.exec('ROLLBACK'));
  await driver.close();
  await assert.rejects(open(), unusable);
  assert.equal(opens, 1);
});

test('in-flight native read prevents connection retirement and another open', async () => {
  const reading = deferred<null>();
  const open = createProcessExclusiveConnectionOpener(async () => ({
    ...fakeDriver(), first: async () => reading.promise,
  }), { runtime: {} });
  const driver = await open();
  const pendingRead = driver.first('SELECT 1', []);
  await Promise.resolve(); // The raw read has started before close.
  await assert.rejects(driver.close(), unusable);
  await assert.rejects(open(), unusable);
  reading.resolve(null);
  await pendingRead;
  await assert.rejects(driver.close(), unusable);
});

test('module re-evaluation and provider remount share one runtime owner', async () => {
  const runtime = {};
  const composition = {};
  let opens = 0;
  const firstEvaluation = reevaluate<typeof import('../../src/data/sqlite/native-database')>('./src/data/sqlite/native-database.ts');
  const firstModule = firstEvaluation.createProcessExclusiveConnectionOpener(async () => { opens++; return fakeDriver(); }, { runtime, version: 'v3', owner: composition });
  const existing = await firstModule();
  const secondEvaluation = reevaluate<typeof import('../../src/data/sqlite/native-database')>('./src/data/sqlite/native-database.ts');
  assert.notStrictEqual(firstEvaluation, secondEvaluation);
  assert.notStrictEqual(firstEvaluation.createProcessExclusiveConnectionOpener, secondEvaluation.createProcessExclusiveConnectionOpener);
  assert.throws(() => secondEvaluation.createProcessExclusiveConnectionOpener(async () => { opens++; return fakeDriver(); },
    { runtime, version: 'v3', owner: {} }), unusable);
  assert.throws(() => createProcessExclusiveConnectionOpener(async () => { opens++; return fakeDriver(); }, { runtime }), unusable);
  assert.equal(opens, 1);
  await existing.close();
  await assert.rejects(existing.first('SELECT 1', []), unusable);
  assert.throws(() => secondEvaluation.createProcessExclusiveConnectionOpener(async () => { opens++; return fakeDriver(); },
    { runtime, version: 'v3', owner: {} }), unusable);
  const next = await firstModule();
  assert.equal(opens, 2);
  await next.close();
});

test('V10 admission in a new runtime blocks V3 fallback in that runtime', async () => {
  const runtime = {};
  const v10 = createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime, version: 'v10' });
  const driver = await v10();
  assert.throws(() => createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime, version: 'v3' }), unusable);
  await driver.close();
  assert.throws(() => createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime, version: 'v3' }), unusable);
  const next = await v10();
  await next.close();
});

test('registry rejects incompatible versions without replacing them', async () => {
  const runtime = {};
  const incompatible = Object.freeze({ version: 1 });
  const key = Symbol.for('tk-money.synthetic-cash.native-owner');
  Object.defineProperty(runtime, key, { value: incompatible, configurable: false, writable: false });
  assert.throws(() => createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime }), unusable);
  assert.strictEqual(Object.getOwnPropertyDescriptor(runtime, key)?.value, incompatible);
});

test('retirement accepts only the admitted V3 composition identity', async () => {
  const runtime = {};
  let driver!: SqliteDriver;
  let status = 'shared';
  const admitted = { async close() { await driver.close(); status = 'closed'; return true; }, getSnapshot: () => ({ status }) };
  const open = createOwnedOpener(async () => fakeDriver(), { runtime, version: 'v3', owner: admitted });
  driver = await open();
  let wrongCloseCalls = 0;
  const wrong = { async close() { wrongCloseCalls++; return true; }, getSnapshot: () => ({ status: 'closed' }) };
  assert.equal(await retireIsolatedSyntheticV3ForRestart(wrong, runtime), false);
  assert.equal(wrongCloseCalls, 0);
  await driver.exec('SELECT 1');
  assert.equal(await retireIsolatedSyntheticV3ForRestart(admitted, runtime), true);
  await assert.rejects(open(), unusable);
});

test('native V3 and inactive V10 factories retain actual compositions across module re-evaluation', async () => {
  executeOwnershipFixture(`
    const old = reevaluate('./src/platform/accounts/synthetic-accounts-owner.ts');
    const next = reevaluate('./src/platform/accounts/synthetic-accounts-owner.ts');
    const native = require('./src/data/sqlite/native-database.ts');
    assert.notStrictEqual(old, next);
    assert.notStrictEqual(old.getNativeSyntheticAccountsOwner, next.getNativeSyntheticAccountsOwner);
    const owner = old.getNativeSyntheticAccountsOwner({});
    assert.strictEqual(next.getNativeSyntheticAccountsOwner({}), owner);
    assert.strictEqual(old.getNativeSyntheticAccountsOwner({}), owner);
    assert.throws(() => native.createReservedSyntheticConnectionOpener({}, 'v3', {}), error => error.code === 'unusable');
    assert.equal(await native.retireSyntheticV3ForRestart({ close: async () => true, getSnapshot: () => ({ status: 'closed' }) }, {}), false);
    assert.equal(await native.retireSyntheticV3ForRestart(owner, {}), true);
    const v10 = require('./src/platform/accounts/native-v10-account-candidate.ts');
    assert.throws(() => v10.getNativeV10AccountCandidate({}), error => error.code === 'unusable');
  `);
  executeOwnershipFixture(`
    const old = reevaluate('./src/platform/accounts/native-v10-account-candidate.ts');
    const next = reevaluate('./src/platform/accounts/native-v10-account-candidate.ts');
    assert.notStrictEqual(old, next);
    assert.notStrictEqual(old.getNativeV10AccountCandidate, next.getNativeV10AccountCandidate);
    const owner = old.getNativeV10AccountCandidate({});
    assert.strictEqual(next.getNativeV10AccountCandidate({}), owner);
    assert.equal(owner.getSnapshot().status, 'idle');
    const v3 = require('./src/platform/accounts/synthetic-accounts-owner.ts');
    assert.throws(() => v3.getNativeSyntheticAccountsOwner({}), error => error.code === 'unusable');
  `);
});

test('V3 retirement blocks lazy manager reopen and V10 admission until restart', async () => {
  const runtime = {};
  const closing = deferred<void>();
  let oldDriver!: SqliteDriver;
  let status = 'shared';
  const owner = { async close() { await oldDriver.close(); status = 'closed'; return true; }, getSnapshot: () => ({ status }) };
  const openV3 = createProcessExclusiveConnectionOpener(async () => fakeDriver(() => closing.promise), { runtime, owner });
  oldDriver = await openV3();
  const oldManager = createSqliteDatabase(openV3);
  const retirement = retireIsolatedSyntheticV3ForRestart(owner, runtime);
  await assert.rejects(openV3(), unusable);
  await assert.rejects(oldDriver.run('UPDATE stale', []), unusable);
  closing.resolve();
  assert.equal(await retirement, true);
  assert.equal(status, 'closed');
  await assert.rejects(oldManager.initialize(), unusable);
  await assert.rejects(oldDriver.run('UPDATE stale', []), unusable);
  assert.throws(() => createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime, version: 'v10' }), unusable);
});

test('failed V3 retirement and ambiguous close remain terminal', async () => {
  for (const result of [false, true]) {
    const runtime = {};
    const owner = { close: async () => result, getSnapshot: () => ({ status: 'shared' }) };
    const open = createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime, owner });
    const driver = await open();
    assert.equal(await retireIsolatedSyntheticV3ForRestart(owner, runtime), false);
    await assert.rejects(open(), unusable);
    await assert.rejects(driver.exec('SELECT 1'), unusable);
    assert.throws(() => createProcessExclusiveConnectionOpener(async () => fakeDriver(), { runtime, version: 'v10' }), unusable);
  }
  const runtime = {};
  const open = createProcessExclusiveConnectionOpener(async () => fakeDriver(async () => { throw new Error('ambiguous'); }), { runtime });
  const driver = await open();
  await assert.rejects(driver.close(), unusable);
  await assert.rejects(open(), unusable);
});

test('in-flight write and immediate close fail closed without running a queued operation', async () => {
  const runtime = {};
  const writing = deferred<{ changes: number }>();
  let writes = 0;
  const open = createProcessExclusiveConnectionOpener(async () => ({ ...fakeDriver(), run: () => { writes++; return writing.promise; } }), { runtime });
  const driver = await open();
  const pending = driver.run('UPDATE fixture', []);
  await assert.rejects(driver.close(), unusable);
  await assert.rejects(pending, unusable);
  assert.equal(writes, 0);
  await assert.rejects(open(), unusable);

  const started = deferred<{ changes: number }>();
  let startedWrites = 0;
  const second = createProcessExclusiveConnectionOpener(async () => ({
    ...fakeDriver(), run: () => { startedWrites++; return started.promise; },
  }), { runtime: {} });
  const secondDriver = await second();
  const pendingStarted = secondDriver.run('UPDATE fixture', []);
  await Promise.resolve();
  assert.equal(startedWrites, 1);
  await assert.rejects(secondDriver.close(), unusable);
  started.resolve({ changes: 1 });
  assert.deepEqual(await pendingStarted, { changes: 1 });
  await assert.rejects(secondDriver.close(), unusable);
});

test('synchronous underlying driver exceptions become rejected Promises', async () => {
  const runtime = {};
  const sentinel = new Error('driver exception');
  const open = createProcessExclusiveConnectionOpener(async () => ({
    ...fakeDriver(),
    exec: () => { throw sentinel; }, first: () => { throw sentinel; },
    all: () => { throw sentinel; }, run: () => { throw sentinel; },
  }), { runtime });
  const driver = await open();
  for (const operation of [() => driver.exec('SELECT 1'), () => driver.first('SELECT 1', []),
    () => driver.all('SELECT 1', []), () => driver.run('SELECT 1', [])]) {
    let result: Promise<unknown> | undefined;
    assert.doesNotThrow(() => { result = operation(); });
    await assert.rejects(result!, error => error === sentinel);
  }
  await driver.close();
  const next = await open();
  await next.close();
});

test('database manager treats an ambiguous native open as terminal', async () => {
  let opens = 0;
  const database = createSqliteDatabase(async () => {
    opens++;
    throw new SqliteFoundationError('unusable');
  });
  await assert.rejects(database.initialize(), unusable);
  await assert.rejects(database.initialize(), unusable);
  assert.equal(opens, 1);
});

test('inactive native V10 candidate is process stable and opens no database during construction', async () => {
  const dev = globalThis as typeof globalThis & { __DEV__?: boolean };
  const prior = dev.__DEV__;
  try {
    dev.__DEV__ = true;
    const candidate = getNativeV10AccountCandidate();
    assert.strictEqual(getNativeV10AccountCandidate(), candidate);
    assert.equal(candidate.getSnapshot().status, 'idle');
    dev.__DEV__ = false;
    assert.throws(() => getNativeV10AccountCandidate(), /development only/);
    assert.throws(() => getNativeSyntheticAccountsOwner(), /development only/);
    assert.equal(candidate.getSnapshot().status, 'idle');
  } finally { dev.__DEV__ = prior; }
});

test('fresh V10 development admission is inert, exclusive, development-only and never falls back to retained modes', () => {
  executeOwnershipFixture(`
    const first = reevaluate('./src/platform/accounts/native-v10-account-candidate.ts');
    const next = reevaluate('./src/platform/accounts/native-v10-account-candidate.ts');
    const native = require('./src/data/sqlite/native-database.ts');
    const v3 = require('./src/platform/accounts/synthetic-accounts-owner.ts');
    const unusable = error => error.code === 'unusable';
    assert.notStrictEqual(first, next);
    assert.notStrictEqual(first.getNativeV10DevelopmentOwner, next.getNativeV10DevelopmentOwner);
    assert.notEqual(native.SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME, native.SYNTHETIC_CASH_DATABASE_NAME);
    assert.equal(native.SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME, 'tk-money-development-accounts-v10.db');
    globalThis.__DEV__ = false;
    assert.throws(() => first.getNativeV10DevelopmentOwner(), /development only/);
    assert.throws(() => native.createReservedSyntheticConnectionOpener({}, 'v10-development'), /development only/);
    globalThis.__DEV__ = true;
    assert.throws(() => native.createReservedSyntheticConnectionOpener({}, 'unknown'), unusable);
    const owner = first.getNativeV10DevelopmentOwner();
    const policy = require('./src/platform/accounts/isolated-account-upgrade-orchestrator.ts').V11_REMINDER_STARTUP_POLICY;
    assert.equal(owner.startupPolicy, policy);
    assert.strictEqual(next.getNativeV10DevelopmentOwner(), owner);
    const coordinator = require('./src/platform/accounts/account-storage-startup.ts').getAccountStorageStartup(owner);
    assert.strictEqual(reevaluate('./src/platform/accounts/account-storage-startup.ts').getAccountStorageStartup(owner), coordinator);
    assert.equal(owner.getSnapshot().status, 'idle');
    assert.throws(() => v3.getNativeSyntheticAccountsOwner(), unusable);
    assert.throws(() => first.getNativeV10AccountCandidate(), unusable);
    assert.throws(() => native.createReservedSyntheticConnectionOpener({}, 'v10-development'), unusable);
    assert.equal(await owner.close(), true);
    assert.equal(owner.getSnapshot().status, 'closed');
    assert.strictEqual(next.getNativeV10DevelopmentOwner(), owner);
    assert.throws(() => v3.getNativeSyntheticAccountsOwner(), unusable);
    assert.throws(() => first.getNativeV10AccountCandidate(), unusable);
    globalThis.__DEV__ = false;
    assert.throws(() => next.getNativeV10DevelopmentOwner(), /development only/);
  `);
  for (const retained of ['v3', 'v10']) executeOwnershipFixture(`
    const v10 = require('./src/platform/accounts/native-v10-account-candidate.ts');
    const v3 = require('./src/platform/accounts/synthetic-accounts-owner.ts');
    const owner = '${retained}' === 'v3' ? v3.getNativeSyntheticAccountsOwner() : v10.getNativeV10AccountCandidate();
    assert.equal(owner.getSnapshot().status, 'idle');
    assert.throws(() => v10.getNativeV10DevelopmentOwner(), error => error.code === 'unusable');
    assert.equal(owner.getSnapshot().status, 'idle');
  `);
});

test('D04.10d.1 retained PR40 idle owner and coordinator require restart without starting or replacing storage', () => {
  executeOwnershipFixture(`
    const native = require('./src/data/sqlite/native-database.ts');
    const startupModule = require('./src/platform/accounts/account-storage-startup.ts');
    const candidate = require('./src/platform/accounts/native-v10-account-candidate.ts');
    let opens = 0, starts = 0, closes = 0;
    const old = Object.freeze({ startupPolicy: 'atomic-empty-or-exact-v10',
      getSnapshot: () => ({ status: 'idle' }), initialize: async () => { starts++; return true; },
      close: async () => { closes++; return true; } });
    native.createProcessExclusiveConnectionOpener(async () => { opens++; throw new Error('unexpected open'); },
      { owner: old, version: 'v10-development' });
    const coordinator = startupModule.getAccountStorageStartup(old);
    assert.equal(coordinator.getSnapshot(), 'idle');
    assert.throws(() => candidate.getNativeV10DevelopmentOwner(), /Fully restart/);
    assert.throws(() => reevaluate('./src/platform/accounts/native-v10-account-candidate.ts').getNativeV10DevelopmentOwner(), /Fully restart/);
    assert.strictEqual(reevaluate('./src/platform/accounts/account-storage-startup.ts').getAccountStorageStartup(old), coordinator);
    assert.equal(coordinator.getSnapshot(), 'idle');
    assert.equal(starts, 0); assert.equal(opens, 0); assert.equal(closes, 0);
    assert.strictEqual(native.getOrCreateSyntheticComposition('v10-development', () => { throw new Error('replacement'); }), old);
  `);
});

test('D04.10d.1 retained PR40 in-flight empty bootstrap finishes under its original owner and blocks new admission', () => {
  executeOwnershipFixture(`
    const { DatabaseSync } = require('node:sqlite');
    const { mkdtempSync, rmSync } = require('node:fs');
    const { tmpdir } = require('node:os');
    const { join } = require('node:path');
    const native = require('./src/data/sqlite/native-database.ts');
    const { createSqliteDatabase } = require('./src/data/sqlite/database.ts');
    const { INVESTMENT_MIGRATIONS } = require('./src/data/sqlite/investment-migrations.ts');
    const { getAccountStorageStartup } = require('./src/platform/accounts/account-storage-startup.ts');
    const candidate = require('./src/platform/accounts/native-v10-account-candidate.ts');
    const dir = mkdtempSync(join(tmpdir(), 'tk-retained-owner-'));
    const path = join(dir, 'old.db');
    let entered, release, active = 0, opens = 0, closes = 0, commits = 0;
    const atBegin = new Promise(resolve => { entered = resolve; });
    const gate = new Promise(resolve => { release = resolve; });
    let database;
    const old = Object.freeze({ startupPolicy: 'atomic-empty-or-exact-v10',
      initialize: () => database.initialize(), close: () => database.close(),
      getSnapshot: () => ({ status: 'migrating' }) });
    const open = native.createProcessExclusiveConnectionOpener(async () => {
      opens++; active++;
      const db = new DatabaseSync(path);
      return {
        exec: async sql => { db.exec(sql); if (sql === 'BEGIN IMMEDIATE') { entered(); await gate; } if (sql === 'COMMIT') commits++; },
        first: async (sql, params) => db.prepare(sql).get(...params) ?? null,
        all: async (sql, params) => db.prepare(sql).all(...params),
        run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
        close: async () => { db.close(); active--; closes++; },
      };
    }, { owner: old, version: 'v10-development' });
    database = createSqliteDatabase(open, INVESTMENT_MIGRATIONS);
    try {
      const startup = getAccountStorageStartup(old);
      const pending = startup.start();
      await atBegin;
      assert.equal(startup.getSnapshot(), 'running');
      assert.equal(opens, 1); assert.equal(active, 1); assert.equal(commits, 0);
      assert.throws(() => candidate.getNativeV10DevelopmentOwner(), /Fully restart/);
      assert.strictEqual(getAccountStorageStartup(old), startup);
      assert.strictEqual(reevaluate('./src/platform/accounts/account-storage-startup.ts').getAccountStorageStartup(old), startup);
      assert.equal(startup.getSnapshot(), 'running');
      assert.equal(opens, 1); assert.equal(active, 1); assert.equal(closes, 0);
      release(); await pending;
      assert.equal(startup.getSnapshot(), 'settled');
      assert.equal(commits, 1);
      await database.close();
      assert.equal(active, 0); assert.equal(closes, 1);
      const disk = new DatabaseSync(path, { readOnly: true });
      try {
        assert.equal(disk.prepare('PRAGMA user_version').get().user_version, 10);
        assert.equal(disk.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 0);
      } finally { disk.close(); }
      assert.throws(() => candidate.getNativeV10DevelopmentOwner(), /Fully restart/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  `);
});

test('D1 review requires restart for a retained V11 owner with unbounded native reminders', () => {
  executeOwnershipFixture(`
    globalThis.__DEV__ = true;
    const native = require('./src/data/sqlite/native-database.ts');
    const candidate = require('./src/platform/accounts/native-v10-account-candidate.ts');
    let opens = 0, starts = 0, closes = 0;
    const old = Object.freeze({ startupPolicy: 'atomic-default-cash-v1-v11-reminders',
      getSnapshot: () => ({ status: 'runtime' }),
      initialize: async () => { starts++; return true; }, close: async () => { closes++; return true; } });
    native.createProcessExclusiveConnectionOpener(async () => { opens++; throw new Error('unexpected open'); },
      { owner: old, version: 'v10-development' });
    assert.throws(() => candidate.getNativeV10DevelopmentOwner(), /Fully restart/);
    assert.throws(() => reevaluate('./src/platform/accounts/native-v10-account-candidate.ts').getNativeV10DevelopmentOwner(), /Fully restart/);
    assert.strictEqual(native.getOrCreateSyntheticComposition('v10-development', () => { throw new Error('replacement'); }), old);
    assert.equal(opens, 0); assert.equal(starts, 0); assert.equal(closes, 0);
  `);
});
