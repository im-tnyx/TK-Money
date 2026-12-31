import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { ACCOUNT_CLOSE_FAILURE_DIRECTORY, ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME,
  reserveAccountCloseFailureScratch, locateAccountCloseFailureScratch, type AccountScratchAccess } from '../native/account-safety-fixture';
import { createAccountCloseFailureSession, isOutstandingStatementCloseBusy, CLOSE_FAILURE_READY_ASSERTIONS,
  CLOSE_FAILURE_RECOVERY_ASSERTIONS, type CloseFailureDependencies } from '../native/account-close-failure-fixture';

const busy = () => Object.assign(new Error('Error code 5: unable to close due to unfinalized statements or unfinished backups'), { code: 'ERR_INTERNAL_SQLITE_ERROR' });

/** Real host SQLite data, deliberately injected native-like close outcome.
 * Node's close behavior is not evidence of the Expo native close contract. */
function fixture(t: TestContext, mode: 'busy' | 'generic' | 'success' | 'witness-close' | 'inspect-close' = 'busy') {
  const root = mkdtempSync(join(tmpdir(), 'account-close-failure-test-'));
  const directory = join(root, ACCOUNT_CLOSE_FAILURE_DIRECTORY);
  // Model the Android path contract separately from the host SQLite file location.
  const nativeDirectory = "/synthetic/" + basename(root) + "/" + ACCOUNT_CLOSE_FAILURE_DIRECTORY;
  const connections = new Set<DatabaseSync>();
  const opens: string[] = [];
  const closes: string[] = [];
  let targetCalls = 0;
  let targetPrepares = 0;
  function disposeHostHandles() { for (const db of connections) { db.close(); connections.delete(db); } }
  t.after(() => { disposeHostHandles(); rmSync(root, { recursive: true, force: true }); });
  const deps: CloseFailureDependencies = {
    reserveFresh: async () => { mkdirSync(directory); return nativeDirectory; },
    locateExisting: async () => {
      for (const name of [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]) assert.ok(existsSync(join(directory, name)));
      return nativeDirectory;
    },
    open: async (name, settings, path) => {
      assert.equal(path, nativeDirectory);
      const faultTarget = name === ACCOUNT_CLOSE_FAILURE_NAME && settings.finalizeUnusedStatementsBeforeClosing === false;
      assert.deepEqual(settings, faultTarget ? { useNewConnection: true, enableChangeListener: false, finalizeUnusedStatementsBeforeClosing: false } :
        { useNewConnection: true, enableChangeListener: false });
      const db = new DatabaseSync(join(directory, name));
      opens.push(name); connections.add(db);
      const call = () => { if (faultTarget) targetCalls++; };
      return {
        databasePath: nativeDirectory + '/' + name,
        execAsync: async sql => { call(); db.exec(sql); },
        getFirstAsync: async <T>(sql: string, params: (string | number | null)[]) => { call(); return (db.prepare(sql).get(...params) ?? null) as T | null; },
        getAllAsync: async <T>(sql: string, params: (string | number | null)[]) => { call(); return db.prepare(sql).all(...params) as T[]; },
        runAsync: async (sql, params) => { call(); return { changes: Number(db.prepare(sql).run(...params).changes) }; },
        isInTransactionAsync: async () => { call(); return db.isTransaction; },
        prepareAsync: async sql => { assert.ok(faultTarget); targetPrepares++; return db.prepare(sql); },
        closeAsync: async () => {
          closes.push(name);
          if (faultTarget && mode !== 'success') throw mode === 'generic' ? new Error('Error code 5: database is locked') : busy();
          db.close(); connections.delete(db);
          if (mode === 'witness-close' && name === ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME) throw new Error('ambiguous witness close');
          if (mode === 'inspect-close' && name === ACCOUNT_CLOSE_FAILURE_NAME && !faultTarget) throw new Error('ambiguous inspection close');
        },
      };
    },
  };
  return { directory, deps, opens, closes, disposeHostHandles, counters: () => ({ targetCalls, targetPrepares }) };
}

test('close classification requires the pinned native code and outstanding-statement BUSY detail', () => {
  assert.equal(isOutstandingStatementCloseBusy(busy()), true);
  for (const error of [new Error(busy().message), Object.assign(new Error('Error code 5: database is locked'), { code: 'ERR_INTERNAL_SQLITE_ERROR' }),
    Object.assign(new Error(busy().message.replace('code 5', 'code 50')), { code: 'ERR_INTERNAL_SQLITE_ERROR' }), { code: 'ERR_INTERNAL_SQLITE_ERROR', message: busy().message },
    Object.assign(new Error('SQLITE_BUSY'), { code: 'ERR_INTERNAL_SQLITE_ERROR' })]) {
    assert.equal(isOutstandingStatementCloseBusy(error), false);
  }
});

test('new close scratch is exclusive and inspection requires both exact files', () => {
  const parent = '/data/user/0/com.tanik.tkstoragediagnostic.synthetic/files';
  const directory = parent + '/' + ACCOUNT_CLOSE_FAILURE_DIRECTORY;
  let exists = false;
  let witness = false;
  let creates = 0;
  const access: AccountScratchAccess = {
    document: () => ({ uri: 'file:' + parent + '/', exists: true }),
    scratch: uri => ({ uri, get exists() { return exists; },
      create(settings) { assert.deepEqual(settings, { intermediates: false, overwrite: false, idempotent: false }); creates++; exists = true; },
      list: () => [] }),
    database: uri => {
      assert.ok([ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME].some(name => uri === 'file://' + directory + '/' + name));
      return { uri, exists: uri.endsWith('/' + ACCOUNT_CLOSE_FAILURE_NAME) || witness };
    },
  };
  assert.throws(() => locateAccountCloseFailureScratch(access), /scratch-missing-or-inaccessible/);
  assert.equal(reserveAccountCloseFailureScratch(access), directory);
  assert.throws(() => reserveAccountCloseFailureScratch(access), /scratch-already-exists/);
  assert.throws(() => locateAccountCloseFailureScratch(access), /database-missing-or-inaccessible/);
  witness = true;
  assert.equal(locateAccountCloseFailureScratch(access), directory);
  assert.throws(() => locateAccountCloseFailureScratch({ ...access, database: () => ({ uri: 'file:///wrong.db', exists: true }) }), /database-path-mismatch/);
  assert.equal(creates, 1);
});

test('injected close BUSY crosses actual product guard once, records witness and denies same-session actions', async t => {
  const f = fixture(t);
  const session = createAccountCloseFailureSession(f.deps);
  assert.deepEqual(await session.arm(), { status: 'ready', stage: 'sqlite-busy-terminal', assertions: CLOSE_FAILURE_READY_ASSERTIONS });
  assert.deepEqual(f.opens, [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
  assert.deepEqual(f.closes, [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
  assert.deepEqual(f.counters(), { targetCalls: 12, targetPrepares: 1 });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'process' });
  assert.deepEqual(await session.inspect(), { status: 'blocked', stage: 'process' });
  assert.equal(f.closes.length, 2);
  // Host-only teardown stands in for a fresh process; no device PID proof here.
  f.disposeHostHandles();
  assert.deepEqual(await createAccountCloseFailureSession(f.deps).inspect(), { status: 'pass', assertions: CLOSE_FAILURE_RECOVERY_ASSERTIONS });
  assert.deepEqual(f.opens.slice(2), [ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME, ACCOUNT_CLOSE_FAILURE_NAME]);
  assert.deepEqual(f.closes.slice(2), [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
  assert.deepEqual(f.counters(), { targetCalls: 12, targetPrepares: 1 });
});

test('generic close rejection and unexpected success block without witness or target retry', async t => {
  for (const mode of ['generic', 'success'] as const) {
    const f = fixture(t, mode);
    const session = createAccountCloseFailureSession(f.deps);
    assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'native-close' });
    assert.deepEqual(f.closes, [ACCOUNT_CLOSE_FAILURE_NAME]);
    assert.equal(existsSync(join(f.directory, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME)), false);
    assert.deepEqual(await session.inspect(), { status: 'blocked', stage: 'process' });
  }
});

test('witness close rejection never advertises readiness or retries either handle', async t => {
  const f = fixture(t, 'witness-close');
  const session = createAccountCloseFailureSession(f.deps);
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'receipt' });
  assert.deepEqual(f.closes, [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'process' });
});

test('recovery refuses mismatched witness and changed committed baseline', async t => {
  const f = fixture(t);
  assert.equal((await createAccountCloseFailureSession(f.deps).arm()).status, 'ready');
  f.disposeHostHandles();
  const witness = new DatabaseSync(join(f.directory, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME));
  try { witness.exec('UPDATE close_marker SET closes=2'); } finally { witness.close(); }
  assert.deepEqual(await createAccountCloseFailureSession(f.deps).inspect(), { status: 'blocked', stage: 'receipt' });
  assert.deepEqual(f.opens.slice(2), [ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
  const restore = new DatabaseSync(join(f.directory, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME));
  try { restore.exec('UPDATE close_marker SET closes=1'); } finally { restore.close(); }
  const target = new DatabaseSync(join(f.directory, ACCOUNT_CLOSE_FAILURE_NAME));
  try { target.exec('UPDATE close_accounts SET balance=0'); } finally { target.close(); }
  assert.deepEqual(await createAccountCloseFailureSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
});

test('inspection close rejection blocks with one attempt per inspection handle', async t => {
  const f = fixture(t, 'inspect-close');
  assert.equal((await createAccountCloseFailureSession(f.deps).arm()).status, 'ready');
  f.disposeHostHandles();
  assert.deepEqual(await createAccountCloseFailureSession(f.deps).inspect(), { status: 'blocked', stage: 'close' });
  assert.deepEqual(f.closes.slice(2), [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
});

test('invalid reservation and missing inspection files fail before native open', async t => {
  const f = fixture(t);
  assert.deepEqual(await createAccountCloseFailureSession({ ...f.deps, reserveFresh: async () => '/retained/accounts' }).arm(),
    { status: 'blocked', stage: 'reservation' });
  assert.deepEqual(await createAccountCloseFailureSession(f.deps).inspect(), { status: 'blocked', stage: 'reservation' });
  assert.deepEqual(f.opens, []);
});
