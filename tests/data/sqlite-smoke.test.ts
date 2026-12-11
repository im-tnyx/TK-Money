import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { runSqliteSmokeFixture, SQLITE_SMOKE_NAME } from '../native/sqlite-smoke';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'tk-native-smoke-'));
  const path = join(dir, SQLITE_SMOKE_NAME);
  let opens = 0; let closes = 0;
  function open(name: typeof SQLITE_SMOKE_NAME) {
    assert.equal(name, SQLITE_SMOKE_NAME);
    return createSqliteDatabase(async (): Promise<SqliteDriver> => {
      opens++; const db = new DatabaseSync(path);
      return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
        all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
        run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
        close: async () => { db.close(); closes++; } };
    });
  }
  return { open, counts: () => [opens, closes], cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('synthetic smoke opens two managers and survives repeat runs with one account', async () => {
  const f = fixture();
  try {
    assert.deepEqual(await runSqliteSmokeFixture(f.open), { status: 'pass', initialState: 'fresh' });
    assert.deepEqual(f.counts(), [2, 2]);
    assert.deepEqual(await runSqliteSmokeFixture(f.open), { status: 'pass', initialState: 'existing' });
    assert.deepEqual(f.counts(), [4, 4]);
  } finally { f.cleanup(); }
});

test('foreign account is rejected before fixture create and remains unchanged', async () => {
  const f = fixture(); const db = f.open(SQLITE_SMOKE_NAME);
  try {
    await db.write(s => s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['other', 'Other synthetic fixture', 'cash', 'INR', 'active']));
    await db.close();
    await assert.rejects(runSqliteSmokeFixture(f.open), /preserve the fixture/);
    assert.deepEqual((await db.read(s => s.all<{id: string; name: string}>('SELECT id,name FROM accounts', []))).map(row => ({ ...row })), [{ id: 'other', name: 'Other synthetic fixture' }]);
    assert.equal((await db.read(s => s.first<{n: number}>('SELECT count(*) AS n FROM account_create_operations', [])))?.n, 0);
  } finally { await db.close(); f.cleanup(); }
});

test('modified opening is rejected without repair or another account', async () => {
  const f = fixture(); const db = f.open(SQLITE_SMOKE_NAME);
  try {
    await runSqliteSmokeFixture(f.open);
    await db.write(s => s.run('UPDATE ledger_entries SET minor_units=?', [999])); await db.close();
    await assert.rejects(runSqliteSmokeFixture(f.open), /preserve the fixture/);
    assert.equal((await db.read(s => s.first<{minor_units: number}>('SELECT minor_units FROM ledger_entries', [])))?.minor_units, 999);
    assert.equal((await db.read(s => s.first<{n: number}>('SELECT count(*) AS n FROM accounts', [])))?.n, 1);
  } finally { await db.close(); f.cleanup(); }
});

test('single-flight guard blocks concurrent smoke and releases after failure', async () => {
  const f = fixture();
  try {
    const first = runSqliteSmokeFixture(f.open);
    await assert.rejects(runSqliteSmokeFixture(f.open), /already running/);
    await first;
    await assert.rejects(runSqliteSmokeFixture(() => { throw Error('private path'); }), /preserve the fixture/);
    assert.deepEqual(await runSqliteSmokeFixture(f.open), { status: 'pass', initialState: 'existing' });
  } finally { f.cleanup(); }
});

test('unexpected schema object prevents fixture creation without destructive reset', async () => {
  const f = fixture(); const db = f.open(SQLITE_SMOKE_NAME);
  try {
    await db.write(s => s.run('CREATE TABLE unexpected(id TEXT)', [])); await db.close();
    await assert.rejects(runSqliteSmokeFixture(f.open), /preserve the fixture/);
    assert.ok(await db.read(s => s.first("SELECT name FROM sqlite_schema WHERE name='unexpected'", [])));
    assert.equal((await db.read(s => s.first<{n: number}>('SELECT count(*) AS n FROM accounts', [])))?.n, 0);
  } finally { await db.close(); f.cleanup(); }
});
