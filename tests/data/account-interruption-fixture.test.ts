import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { ACCOUNT_INTERRUPTION_DIRECTORY, ACCOUNT_INTERRUPTION_NAME, ACCOUNT_INTERRUPTION_RECEIPT_NAME,
  reserveAccountInterruptionScratch, locateAccountInterruptionScratch, type AccountScratchAccess } from '../native/account-safety-fixture';
import { createAccountInterruptionSession, type InterruptionDependencies } from '../native/account-interruption-fixture';

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'account-interruption-test-'));
  const directory = join(root, ACCOUNT_INTERRUPTION_DIRECTORY);
  // Model the Android path contract separately from the host SQLite file location.
  const nativeDirectory = "/synthetic/" + basename(root) + "/" + ACCOUNT_INTERRUPTION_DIRECTORY;
  const connections = new Set<DatabaseSync>();
  let opens = 0;
  let closes = 0;
  t.after(() => { for (const db of connections) db.close(); rmSync(root, { recursive: true, force: true }); });
  const deps: InterruptionDependencies = {
    reserveFresh: async () => { mkdirSync(directory); return nativeDirectory; },
    locateExisting: async () => {
      for (const name of [ACCOUNT_INTERRUPTION_NAME, ACCOUNT_INTERRUPTION_RECEIPT_NAME]) assert.equal(existsSync(join(directory, name)), true);
      return nativeDirectory;
    },
    open: async (name, settings, path) => {
      assert.deepEqual(settings, { useNewConnection: true, enableChangeListener: false });
      assert.equal(path, nativeDirectory);
      assert.ok(name === ACCOUNT_INTERRUPTION_NAME || name === ACCOUNT_INTERRUPTION_RECEIPT_NAME);
      const db = new DatabaseSync(join(directory, name));
      connections.add(db); opens++;
      return {
        databasePath: nativeDirectory + '/' + name,
        execAsync: async sql => { db.exec(sql); },
        getAllAsync: async <T>(sql: string) => db.prepare(sql).all() as T[],
        isInTransactionAsync: async () => db.isTransaction,
        closeAsync: async () => { db.close(); connections.delete(db); closes++; },
      };
    },
  };
  return { directory, deps, counts: () => ({ opens, closes }), connections };
}

test('interruption scratch is exclusive, separate, and inspect requires both exact files', () => {
  const parent = '/data/user/0/com.tanik.tkstoragediagnostic.synthetic/files';
  const path = parent + '/' + ACCOUNT_INTERRUPTION_DIRECTORY;
  let exists = false;
  let markerExists = false;
  let creates = 0;
  let checks = 0;
  const access: AccountScratchAccess = {
    document: () => ({ uri: 'file:' + parent + '/', exists: true }),
    scratch: uri => {
      assert.equal(uri, 'file://' + path);
      return { uri: 'file:' + path + '/', get exists() { return exists; },
        create(options) { assert.deepEqual(options, { intermediates: false, overwrite: false, idempotent: false }); creates++; exists = true; },
        list: () => [],
      };
    },
    database: uri => {
      checks++;
      assert.ok(uri === 'file://' + path + '/' + ACCOUNT_INTERRUPTION_NAME || uri === 'file://' + path + '/' + ACCOUNT_INTERRUPTION_RECEIPT_NAME);
      return { uri, exists: uri.endsWith(ACCOUNT_INTERRUPTION_NAME) || markerExists };
    },
  };
  assert.throws(() => locateAccountInterruptionScratch(access), /scratch-missing-or-inaccessible/);
  assert.equal(reserveAccountInterruptionScratch(access), path);
  assert.throws(() => reserveAccountInterruptionScratch(access), /scratch-already-exists/);
  assert.throws(() => locateAccountInterruptionScratch(access), /database-missing-or-inaccessible/);
  markerExists = true;
  assert.equal(locateAccountInterruptionScratch(access), path);
  assert.throws(() => locateAccountInterruptionScratch({ ...access, database: () => ({ uri: 'file:///other.db', exists: true }) }), /database-path-mismatch/);
  assert.equal(creates, 1);
  assert.equal(checks, 4);
});

test('arm holds both native-like connections and forbids all same-session actions', async t => {
  const f = fixture(t);
  const session = createAccountInterruptionSession(f.deps);
  assert.deepEqual(await session.arm(), { status: 'ready', stage: 'uncommitted' });
  assert.deepEqual(f.counts(), { opens: 2, closes: 0 });
  assert.deepEqual([...f.connections].map(db => db.isTransaction), [true, false]);
  assert.deepEqual(await session.inspect(), { status: 'blocked', stage: 'process' });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'process' });
  assert.deepEqual(f.counts(), { opens: 2, closes: 0 });
});

test('reservation and unproved transaction block before readiness', async t => {
  const f = fixture(t);
  const bad = createAccountInterruptionSession({ ...f.deps, reserveFresh: async () => '/retained/accounts' });
  assert.deepEqual(await bad.arm(), { status: 'blocked', stage: 'reservation' });
  assert.deepEqual(f.counts(), { opens: 0, closes: 0 });
  const noTransaction = createAccountInterruptionSession({ ...f.deps, open: async (...args) => {
    const db = await f.deps.open(...args);
    return { ...db, isInTransactionAsync: async () => false };
  } });
  assert.deepEqual(await noTransaction.arm(), { status: 'blocked', stage: 'transaction' });
  assert.deepEqual(f.counts(), { opens: 1, closes: 1 });
  assert.equal(existsSync(join(f.directory, ACCOUNT_INTERRUPTION_RECEIPT_NAME)), false);
});

test('receipt failure never advertises ready and closes the writer', async t => {
  const f = fixture(t);
  const session = createAccountInterruptionSession({ ...f.deps, open: async (...args) => {
    if (args[0] === ACCOUNT_INTERRUPTION_RECEIPT_NAME) throw new Error('synthetic receipt failure');
    return f.deps.open(...args);
  } });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'receipt' });
  assert.deepEqual(f.counts(), { opens: 1, closes: 1 });
  assert.deepEqual(await createAccountInterruptionSession(f.deps).inspect(), { status: 'blocked', stage: 'reservation' });
});

test('external host process kill after actual writer readiness restores exact baseline; committed contamination fails', { timeout: 20000 }, async t => {
  const f = fixture(t);
  const script = `
    const { DatabaseSync } = require('node:sqlite');
    const { mkdirSync } = require('node:fs');
    const { basename, join } = require('node:path');
    const { createAccountInterruptionSession } = require(process.argv[1]);
    const directory = process.argv[2];
    const nativeDirectory = "/synthetic/" + basename(require("node:path").dirname(directory)) + "/" + basename(directory);
    (async () => {
      const session = createAccountInterruptionSession({
        reserveFresh: async () => { mkdirSync(directory); return nativeDirectory; },
        locateExisting: async () => { throw Error('not an inspect process'); },
        open: async (name, options, path) => {
          if (path !== nativeDirectory) throw Error("Unexpected logical path");
          const db = new DatabaseSync(join(directory, name));
          return { databasePath: nativeDirectory + '/' + name, execAsync: async sql => db.exec(sql),
            getAllAsync: async sql => db.prepare(sql).all(), isInTransactionAsync: async () => db.isTransaction,
            closeAsync: async () => db.close() };
        },
      });
      const result = await session.arm();
      console.log(JSON.stringify(result));
      if (result.status !== 'ready') { process.exitCode = 1; return; }
      setInterval(() => { void session; }, 1000);
    })().catch(error => { console.error(error); process.exitCode = 1; });
  `;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=commonjs', '-e', script, resolve('tests/native/account-interruption-fixture.ts'), f.directory], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  const exit = once(child, 'exit');
  let stderr = '';
  child.stderr.on('data', data => { stderr += String(data); });
  const lines = createInterface({ input: child.stdout });
  try {
    const ready = await Promise.race([once(lines, 'line').then(([line]) => String(line)), exit.then(() => { throw Error('Child exited before readiness: ' + stderr); })]);
    assert.deepEqual(JSON.parse(ready), { status: 'ready', stage: 'uncommitted' });
    assert.equal(child.exitCode, null);
    assert.equal(child.kill('SIGKILL'), true);
    const [, signal] = await exit;
    assert.equal(signal, 'SIGKILL');
  } finally {
    lines.close();
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL'); await exit; }
  }
  assert.deepEqual(await createAccountInterruptionSession(f.deps).inspect(), { status: 'pass' });
  assert.deepEqual(f.counts(), { opens: 2, closes: 2 });
  const db = new DatabaseSync(join(f.directory, ACCOUNT_INTERRUPTION_NAME));
  try { db.exec("UPDATE interruption_accounts SET balance=12500; INSERT INTO interruption_receipts VALUES ('pending',2500);"); } finally { db.close(); }
  assert.deepEqual(await createAccountInterruptionSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
  const witness = new DatabaseSync(join(f.directory, ACCOUNT_INTERRUPTION_RECEIPT_NAME));
  try { witness.exec("UPDATE interruption_marker SET phase='wrong';"); } finally { witness.close(); }
  assert.deepEqual(await createAccountInterruptionSession(f.deps).inspect(), { status: 'blocked', stage: 'receipt' });
});

test('restart inspection never retries an ambiguous writer or witness close', async t => {
  for (const failedName of [ACCOUNT_INTERRUPTION_NAME, ACCOUNT_INTERRUPTION_RECEIPT_NAME]) {
    const f = fixture(t);
    assert.deepEqual(await createAccountInterruptionSession(f.deps).arm(), { status: 'ready', stage: 'uncommitted' });
    // Host-only disposal of the arm handles models a fresh inspection connection.
    for (const db of f.connections) { db.close(); f.connections.delete(db); }
    const attempts: string[] = [];
    const session = createAccountInterruptionSession({ ...f.deps, open: async (...args) => {
      const db = await f.deps.open(...args);
      return { ...db, closeAsync: async () => {
        attempts.push(args[0]);
        await db.closeAsync();
        // Inject a lost response after host close; not native failure evidence.
        if (args[0] === failedName) throw new Error('ambiguous close');
      } };
    } });
    assert.deepEqual(await session.inspect(), { status: 'blocked', stage: 'close' });
    assert.deepEqual(attempts, [ACCOUNT_INTERRUPTION_NAME, ACCOUNT_INTERRUPTION_RECEIPT_NAME]);
    assert.equal(f.connections.size, 0);
  }
});
