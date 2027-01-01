import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { ACCOUNT_SAFETY_NAME, ACCOUNT_SAFETY_DIRECTORY, inspectAccountSafetyAfterRestart, runAccountSafetyFixture, reserveAccountScratch, locateAccountScratch, type AccountScratchAccess } from '../native/account-safety-fixture';

function fixture(t: TestContext, mode: 'normal' | 'bad-path' | 'alias-diverges' | 'close-fails' = 'normal', failAt = 1) {
  const root = mkdtempSync(join(tmpdir(), 'account-safety-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, 'tk-money-account-safety-fixture-v1');
  // Keep the native Android path contract independent of Windows/POSIX host storage.
  const nativeDirectory = '/synthetic/' + basename(root) + '/' + ACCOUNT_SAFETY_DIRECTORY;
  let opened = 0;
  let closed = 0;
  const deps = {
    reserveFresh: async () => {
      if (mode === 'bad-path') return '/real/accounts';
      mkdirSync(directory);
      return nativeDirectory;
    },
    open: async (name: typeof ACCOUNT_SAFETY_NAME, options: { useNewConnection: true; enableChangeListener: false }, path: string) => {
      assert.equal(name, ACCOUNT_SAFETY_NAME);
      assert.deepEqual(options, { useNewConnection: true, enableChangeListener: false });
      assert.ok(path === nativeDirectory || path === nativeDirectory + '/.');
      const isAlias = path.endsWith('/.');
      const file = mode === 'alias-diverges' && isAlias ? join(directory, 'other.db') : join(directory, name);
      const raw = new DatabaseSync(file);
      opened++;
      return {
        databasePath: mode === 'alias-diverges' && isAlias ? nativeDirectory + '/other.db' : nativeDirectory + '/' + name,
        execAsync: async (sql: string) => { raw.exec(sql); },
        getFirstAsync: async <T>(sql: string): Promise<T | null> => (raw.prepare(sql).get() ?? null) as T | null,
        closeAsync: async () => {
          closed++;
          raw.close();
          // Host-injected lost close response, not an actual native close failure.
          if (mode === 'close-fails' && closed === failAt) throw new Error('ambiguous close');
        },
      };
    },
  };
  return { deps, directory, nativeDirectory, counts: () => ({ opened, closed }) };
}

test('disposable file exercises same-file alias, busy lock, rollback, abandoned transaction, ambiguous reply and reopen', async t => {
  const f = fixture(t);
  assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'pass' });
  assert.deepEqual(await inspectAccountSafetyAfterRestart({
    locateExisting: async () => {
      assert.equal(existsSync(join(f.directory, ACCOUNT_SAFETY_NAME)), true);
      return f.nativeDirectory;
    },
    open: f.deps.open,
  }), { status: 'pass' });
  assert.deepEqual(f.counts(), { opened: 5, closed: 5 });
});

test('invalid scratch location rejects before any open', async t => {
  const f = fixture(t, 'bad-path');
  assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'blocked', stage: 'reservation' });
  assert.deepEqual(f.counts(), { opened: 0, closed: 0 });
});

test('alias pointing elsewhere cannot establish same-file acceptance', async t => {
  const f = fixture(t, 'alias-diverges');
  assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'blocked', stage: 'alias' });
  assert.equal(f.counts().opened, 3);
});

test('ambiguous close blocks acceptance without a duplicate close at any explicit close site', async t => {
  for (const [failAt, stage, count] of [[1, 'alias', 3], [2, 'abandoned-transaction', 3], [3, 'close', 3], [4, 'reopen', 4]] as const) {
    const f = fixture(t, 'close-fails', failAt);
    assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'blocked', stage });
    assert.deepEqual(f.counts(), { opened: count, closed: count });
  }
});

test('restart inspection never retries an ambiguous close', async t => {
  const f = fixture(t, 'close-fails', 5);
  assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'pass' });
  assert.deepEqual(await inspectAccountSafetyAfterRestart({
    locateExisting: async () => f.nativeDirectory,
    open: f.deps.open,
  }), { status: 'blocked', stage: 'close' });
  assert.deepEqual(f.counts(), { opened: 5, closed: 5 });
});

test('disposable uncommitted migration is absent after a separate host process exits', t => {
  const root = mkdtempSync(join(tmpdir(), 'account-interrupted-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, ACCOUNT_SAFETY_NAME);
  const script = `import { DatabaseSync } from 'node:sqlite'; const db = new DatabaseSync(process.argv[1]); db.exec("CREATE TABLE marker(id INTEGER); BEGIN IMMEDIATE; CREATE TABLE partial(id INTEGER); PRAGMA user_version=7;"); process.exit(0);`;
  execFileSync(process.execPath, ['--input-type=module', '-e', script, file]);
  const db = new DatabaseSync(file);
  try {
    assert.equal((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 0);
    assert.equal((db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name='partial'").get() as { n: number }).n, 0);
    assert.equal((db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name='marker'").get() as { n: number }).n, 1);
  } finally { db.close(); }
});

function scratchFixture(mode = 'normal') {
  const parent = '/data/user/0/com.tanik.tkstoragediagnostic.synthetic/files';
  const path = parent + '/' + ACCOUNT_SAFETY_DIRECTORY;
  let exists = mode === 'exists' || mode.startsWith('inspect');
  let creates = 0;
  let lists = 0;
  let fileChecks = 0;
  const access: AccountScratchAccess = {
    document: () => ({ uri: mode === 'authority' ? 'file://host' + parent : 'file:/' + parent.slice(1) + '/', exists: mode !== 'parent-missing' }),
    scratch: uri => {
      assert.equal(uri, 'file://' + path);
      return {
        uri: mode === 'escaped' ? 'file:///other/' + ACCOUNT_SAFETY_DIRECTORY : 'file://' + path + '/',
        get exists() { return exists; },
        create(options) {
          creates++;
          assert.deepEqual(options, { intermediates: false, overwrite: false, idempotent: false });
          if (mode === 'create-fails') throw new Error('private /native/path');
          if (mode !== 'invisible') exists = true;
        },
        list() {
          lists++;
          if (mode === 'list-fails') throw new Error('private /native/path');
          return mode === 'nonempty' ? [{}] : [];
        },
      };
    },
    database: uri => {
      fileChecks++;
      assert.equal(uri, 'file://' + path + '/' + ACCOUNT_SAFETY_NAME);
      return { uri: mode === 'inspect-wrong-file' ? 'file:///other.db' : uri, exists: mode === 'inspect-present' || mode === 'inspect-wrong-file' };
    },
  };
  return { access, path, counts: () => ({ creates, lists, fileChecks }) };
}

test('native URI spellings reserve exactly the direct document child without overwrite', () => {
  const f = scratchFixture();
  assert.equal(reserveAccountScratch(f.access), f.path);
  assert.deepEqual(f.counts(), { creates: 1, lists: 1, fileChecks: 0 });
  assert.throws(() => reserveAccountScratch(f.access), /^Error: scratch-already-exists$/);
  assert.deepEqual(f.counts(), { creates: 1, lists: 1, fileChecks: 0 });
});

test('reservation failures are distinct, bounded and block before SQLite opens', async () => {
  for (const [mode, reason, creates] of [
    ['authority', 'document-path-invalid', 0], ['parent-missing', 'document-inaccessible', 0],
    ['escaped', 'scratch-path-mismatch', 0], ['exists', 'scratch-already-exists', 0],
    ['create-fails', 'scratch-create-failed', 1], ['invisible', 'scratch-missing-or-inaccessible', 1],
    ['list-fails', 'scratch-list-failed', 1], ['nonempty', 'scratch-not-empty', 1],
  ] as const) {
    const f = scratchFixture(mode);
    const result = await runAccountSafetyFixture({
      reserveFresh: async () => reserveAccountScratch(f.access),
      open: async () => { assert.fail('SQLite must not open'); },
    });
    assert.deepEqual(result, { status: 'blocked', stage: 'reservation', reason }, mode);
    assert.equal(f.counts().creates, creates);
    assert.equal(f.counts().fileChecks, 0);
  }
});

test('restart admission distinguishes missing directory, missing database and wrong file without creating anything', async () => {
  for (const [mode, reason, fileChecks] of [
    ['normal', 'scratch-missing-or-inaccessible', 0],
    ['inspect-missing', 'database-missing-or-inaccessible', 1],
    ['inspect-wrong-file', 'database-path-mismatch', 1],
  ] as const) {
    const f = scratchFixture(mode);
    assert.deepEqual(await inspectAccountSafetyAfterRestart({
      locateExisting: async () => locateAccountScratch(f.access),
      open: async () => { assert.fail('SQLite must not open'); },
    }), { status: 'blocked', stage: 'reservation', reason });
    assert.deepEqual(f.counts(), { creates: 0, lists: 0, fileChecks });
  }
  const f = scratchFixture('inspect-present');
  assert.equal(locateAccountScratch(f.access), f.path);
  assert.deepEqual(f.counts(), { creates: 0, lists: 0, fileChecks: 1 });
});

test('unsafe local URI spellings are not silently normalized', () => {
  const f = scratchFixture();
  for (const uri of ['file:////data', 'file://host/data', 'content://provider/data', 'file:///data/../files',
    'file:///data/./files', 'file:///data//files', 'file:///data/%2e%2e', 'file:///data?x', 'file:///data#x', 'file:///data\\files', 'file:///data//']) {
    assert.throws(() => reserveAccountScratch({ ...f.access, document: () => ({ uri, exists: true }) }), /^Error: document-path-invalid$/);
  }
  assert.deepEqual(f.counts(), { creates: 0, lists: 0, fileChecks: 0 });
});
