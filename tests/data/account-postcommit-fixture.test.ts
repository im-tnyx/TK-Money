import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { ACCOUNT_POSTCOMMIT_DIRECTORY, ACCOUNT_POSTCOMMIT_NAME, ACCOUNT_POSTCOMMIT_RECEIPT_NAME,
  reserveAccountPostCommitScratch, locateAccountPostCommitScratch, type AccountScratchAccess } from '../native/account-safety-fixture';
import { createAccountPostCommitSession, POSTCOMMIT_ASSERTIONS, type PostCommitDependencies } from '../native/account-postcommit-fixture';

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'account-postcommit-test-'));
  const directory = join(root, ACCOUNT_POSTCOMMIT_DIRECTORY);
  // Model the Android path contract separately from the host SQLite file location.
  const nativeDirectory = "/synthetic/" + basename(root) + "/" + ACCOUNT_POSTCOMMIT_DIRECTORY;
  const connections = new Set<DatabaseSync>();
  let opens = 0;
  let closes = 0;
  t.after(() => { for (const db of connections) db.close(); rmSync(root, { recursive: true, force: true }); });
  const deps: PostCommitDependencies = {
    reserveFresh: async () => { mkdirSync(directory); return nativeDirectory; },
    locateExisting: async () => {
      for (const name of [ACCOUNT_POSTCOMMIT_NAME, ACCOUNT_POSTCOMMIT_RECEIPT_NAME]) assert.equal(existsSync(join(directory, name)), true);
      return nativeDirectory;
    },
    open: async (name, settings, path) => {
      assert.deepEqual(settings, { useNewConnection: true, enableChangeListener: false });
      assert.equal(path, nativeDirectory);
      assert.ok(name === ACCOUNT_POSTCOMMIT_NAME || name === ACCOUNT_POSTCOMMIT_RECEIPT_NAME);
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

test('post-commit scratch is exclusive, separate, and inspect requires both exact files', () => {
  const parent = '/data/user/0/com.tanik.tkstoragediagnostic.synthetic/files';
  const path = parent + '/' + ACCOUNT_POSTCOMMIT_DIRECTORY;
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
      assert.ok(uri === 'file://' + path + '/' + ACCOUNT_POSTCOMMIT_NAME || uri === 'file://' + path + '/' + ACCOUNT_POSTCOMMIT_RECEIPT_NAME);
      return { uri, exists: uri.endsWith(ACCOUNT_POSTCOMMIT_NAME) || markerExists };
    },
  };
  assert.throws(() => locateAccountPostCommitScratch(access), /scratch-missing-or-inaccessible/);
  assert.equal(reserveAccountPostCommitScratch(access), path);
  assert.throws(() => reserveAccountPostCommitScratch(access), /scratch-already-exists/);
  assert.throws(() => locateAccountPostCommitScratch(access), /database-missing-or-inaccessible/);
  markerExists = true;
  assert.equal(locateAccountPostCommitScratch(access), path);
  assert.throws(() => locateAccountPostCommitScratch({ ...access, database: () => ({ uri: 'file:///other.db', exists: true }) }), /database-path-mismatch/);
  assert.equal(creates, 1);
  assert.equal(checks, 4);
});

test('post-commit arm holds both connections outside a transaction and forbids same-session actions', async t => {
  const f = fixture(t);
  const session = createAccountPostCommitSession(f.deps);
  assert.deepEqual(await session.arm(), { status: 'ready', stage: 'committed-unacknowledged' });
  assert.deepEqual(f.counts(), { opens: 2, closes: 0 });
  assert.deepEqual([...f.connections].map(db => db.isTransaction), [false, false]);
  assert.deepEqual(await session.inspect(), { status: 'blocked', stage: 'process' });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'process' });
  assert.deepEqual(f.counts(), { opens: 2, closes: 0 });
});

test('reservation and unproved transaction block before readiness', async t => {
  const f = fixture(t);
  const bad = createAccountPostCommitSession({ ...f.deps, reserveFresh: async () => '/retained/accounts' });
  assert.deepEqual(await bad.arm(), { status: 'blocked', stage: 'reservation' });
  assert.deepEqual(f.counts(), { opens: 0, closes: 0 });
  const noTransaction = createAccountPostCommitSession({ ...f.deps, open: async (...args) => {
    const db = await f.deps.open(...args);
    return { ...db, isInTransactionAsync: async () => false };
  } });
  assert.deepEqual(await noTransaction.arm(), { status: 'blocked', stage: 'transaction' });
  assert.deepEqual(f.counts(), { opens: 1, closes: 1 });
  assert.equal(existsSync(join(f.directory, ACCOUNT_POSTCOMMIT_RECEIPT_NAME)), false);
});

test('receipt failure never advertises ready and closes the writer', async t => {
  const f = fixture(t);
  const session = createAccountPostCommitSession({ ...f.deps, open: async (...args) => {
    if (args[0] === ACCOUNT_POSTCOMMIT_RECEIPT_NAME) throw new Error('synthetic receipt failure');
    return f.deps.open(...args);
  } });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'receipt' });
  assert.deepEqual(f.counts(), { opens: 1, closes: 1 });
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'reservation' });
});

test('external host process kill after native COMMIT preserves exact once-only operation; corruption blocks', { timeout: 20000 }, async t => {
  const f = fixture(t);
  const script = `
    const { DatabaseSync } = require('node:sqlite');
    const { mkdirSync } = require('node:fs');
    const { basename, join } = require('node:path');
    const { createAccountPostCommitSession } = require(process.argv[1]);
    const directory = process.argv[2];
    const nativeDirectory = "/synthetic/" + basename(require("node:path").dirname(directory)) + "/" + basename(directory);
    (async () => {
      const session = createAccountPostCommitSession({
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
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=commonjs', '-e', script, resolve('tests/native/account-postcommit-fixture.ts'), f.directory], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  const exit = once(child, 'exit');
  let stderr = '';
  child.stderr.on('data', data => { stderr += String(data); });
  const lines = createInterface({ input: child.stdout });
  try {
    const ready = await Promise.race([once(lines, 'line').then(([line]) => String(line)), exit.then(() => { throw Error('Child exited before readiness: ' + stderr); })]);
    assert.deepEqual(JSON.parse(ready), { status: 'ready', stage: 'committed-unacknowledged' });
    assert.equal(child.exitCode, null);
    assert.equal(child.kill('SIGKILL'), true);
    const [, signal] = await exit;
    assert.equal(signal, 'SIGKILL');
  } finally {
    lines.close();
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL'); await exit; }
  }
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'pass', assertions: POSTCOMMIT_ASSERTIONS });
  assert.deepEqual(f.counts(), { opens: 2, closes: 2 });
  const edit = (sql: string) => {
    const db = new DatabaseSync(join(f.directory, ACCOUNT_POSTCOMMIT_NAME));
    try { db.exec(sql); } finally { db.close(); }
  };
  edit("UPDATE postcommit_accounts SET balance=10000;");
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
  edit("UPDATE postcommit_accounts SET balance=12500; INSERT INTO postcommit_receipts VALUES ('duplicate',2500);");
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
  edit("DELETE FROM postcommit_receipts WHERE id='duplicate'; DELETE FROM postcommit_operations WHERE id='synthetic-op-v1';");
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
  edit("INSERT INTO postcommit_operations VALUES ('synthetic-op-v1',2500); CREATE TABLE partial(id INTEGER);");
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
  edit("DROP TABLE partial; PRAGMA user_version=1;");
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'recovery' });
  edit("PRAGMA user_version=2;");
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'pass', assertions: POSTCOMMIT_ASSERTIONS });
  const witness = new DatabaseSync(join(f.directory, ACCOUNT_POSTCOMMIT_RECEIPT_NAME));
  try { witness.exec("UPDATE postcommit_marker SET phase='wrong';"); } finally { witness.close(); }
  assert.deepEqual(await createAccountPostCommitSession(f.deps).inspect(), { status: 'blocked', stage: 'receipt' });
});

test('native COMMIT rejection never writes readiness or retries', async t => {
  const f = fixture(t);
  let commits = 0;
  const session = createAccountPostCommitSession({ ...f.deps, open: async (...args) => {
    const db = await f.deps.open(...args);
    return { ...db, execAsync: async sql => {
      if (sql === 'COMMIT;') { commits++; throw new Error('injected COMMIT rejection'); }
      await db.execAsync(sql);
    } };
  } });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'commit' });
  assert.equal(commits, 1);
  assert.deepEqual(f.counts(), { opens: 1, closes: 1 });
  assert.equal(existsSync(join(f.directory, ACCOUNT_POSTCOMMIT_RECEIPT_NAME)), false);
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'process' });
});

test('returned COMMIT with transaction still active cannot advertise readiness', async t => {
  const f = fixture(t);
  const session = createAccountPostCommitSession({ ...f.deps, open: async (...args) => {
    const db = await f.deps.open(...args);
    return { ...db, execAsync: async sql => { if (sql !== 'COMMIT;') await db.execAsync(sql); } };
  } });
  assert.deepEqual(await session.arm(), { status: 'blocked', stage: 'commit' });
  assert.equal(existsSync(join(f.directory, ACCOUNT_POSTCOMMIT_RECEIPT_NAME)), false);
  assert.deepEqual(f.counts(), { opens: 1, closes: 1 });
});

test('ambiguous recovery close blocks without retry or assertion evidence', async t => {
  const f = fixture(t);
  assert.deepEqual(await createAccountPostCommitSession(f.deps).arm(), { status: 'ready', stage: 'committed-unacknowledged' });
  // Host cleanup only; true external kill is covered by the separate child test.
  for (const db of f.connections) db.close();
  f.connections.clear();
  let attempts = 0;
  const inspection = createAccountPostCommitSession({ ...f.deps, open: async (...args) => {
    const db = await f.deps.open(...args);
    return { ...db, closeAsync: async () => {
      if (args[0] === ACCOUNT_POSTCOMMIT_NAME) { attempts++; throw new Error('injected close rejection'); }
      await db.closeAsync();
    } };
  } });
  assert.deepEqual(await inspection.inspect(), { status: 'blocked', stage: 'close' });
  assert.equal(attempts, 1);
});
