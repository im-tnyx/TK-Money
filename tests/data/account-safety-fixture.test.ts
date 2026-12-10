import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { ACCOUNT_SAFETY_NAME, inspectAccountSafetyAfterRestart, runAccountSafetyFixture } from '../native/account-safety-fixture';

function fixture(t: TestContext, mode: 'normal' | 'bad-path' | 'alias-diverges' | 'close-fails' = 'normal') {
  const root = mkdtempSync(join(tmpdir(), 'account-safety-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const directory = join(root, 'tk-money-account-safety-fixture-v1');
  let opened = 0;
  let closed = 0;
  const deps = {
    reserveFresh: async () => {
      if (mode === 'bad-path') return '/real/accounts';
      mkdirSync(directory);
      return directory;
    },
    open: async (name: typeof ACCOUNT_SAFETY_NAME, options: { useNewConnection: true; enableChangeListener: false }, path: string) => {
      assert.equal(name, ACCOUNT_SAFETY_NAME);
      assert.deepEqual(options, { useNewConnection: true, enableChangeListener: false });
      const isAlias = path.endsWith('/.');
      const file = mode === 'alias-diverges' && isAlias ? join(directory, 'other.db') : join(path, name);
      const raw = new DatabaseSync(file);
      opened++;
      return {
        databasePath: mode === 'alias-diverges' && isAlias ? file : join(directory, name),
        execAsync: async (sql: string) => { raw.exec(sql); },
        getFirstAsync: async <T>(sql: string): Promise<T | null> => (raw.prepare(sql).get() ?? null) as T | null,
        closeAsync: async () => {
          closed++;
          if (mode === 'close-fails' && closed === 1) throw new Error('ambiguous close');
          raw.close();
        },
      };
    },
  };
  return { deps, directory, counts: () => ({ opened, closed }) };
}

test('disposable file exercises same-file alias, busy lock, rollback, abandoned transaction, ambiguous reply and reopen', async t => {
  const f = fixture(t);
  assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'pass' });
  assert.deepEqual(await inspectAccountSafetyAfterRestart({
    locateExisting: async () => {
      assert.equal(existsSync(join(f.directory, ACCOUNT_SAFETY_NAME)), true);
      return f.directory;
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

test('ambiguous close blocks acceptance', async t => {
  const f = fixture(t, 'close-fails');
  assert.deepEqual(await runAccountSafetyFixture(f.deps), { status: 'blocked', stage: 'alias' });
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
