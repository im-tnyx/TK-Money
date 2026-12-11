import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createSqliteDatabase, SqliteFoundationError, type SqliteValue } from '../../src/data/sqlite/database';
import { createExpoSqliteOpener, type ExpoSqliteOpen } from '../../src/data/sqlite/expo-driver';

/** Real SQLite behind an Expo-shaped test double, not an Expo native runtime. */
const openFixture: ExpoSqliteOpen = async (name, options, directory) => {
  assert.deepEqual(options, { useNewConnection: true, enableChangeListener: false });
  const db = new DatabaseSync(join(directory, name));
  return {
    execAsync: async sql => { db.exec(sql); },
    getFirstAsync: async <T>(sql: string, params: SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    getAllAsync: async <T>(sql: string, params: SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    runAsync: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    closeAsync: async () => { db.close(); },
  };
};

test('explicit location, lazy fresh connection, binding and persistence after close', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'tk-expo-driver-'));
  let opens = 0;
  const location = { name: 'fixture.db', directory };
  const opener = createExpoSqliteOpener(async (...args) => { opens++; assert.equal(args[0], 'fixture.db'); assert.equal(args[2], directory); return openFixture(...args); }, location);
  location.name = 'changed.db';
  const db = createSqliteDatabase(opener);
  const name = "Fixture'); DROP TABLE accounts; --";
  try {
    assert.equal(opens, 0);
    await Promise.all([db.initialize(), db.initialize()]);
    assert.equal(opens, 1);
    const params = Object.freeze(['a', name, 'cash', 'INR', 'active']);
    assert.equal((await db.write(s => s.run('INSERT INTO accounts VALUES (?, ?, ?, ?, ?)', params))).changes, 1);
    assert.equal((await db.read(s => s.first<{ name: string }>('SELECT name FROM accounts WHERE id=?', ['a'])))?.name, name);
    assert.equal(await db.read(s => s.first('SELECT name FROM accounts WHERE id=?', ['missing'])), null);
    await db.close();
    assert.equal((await db.read(s => s.all<{ name: string }>('SELECT name FROM accounts', []))).map(row => row.name)[0], name);
    assert.equal(opens, 2);
  } finally { await db.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('manager rollback and foreign keys hold through the Expo-shaped boundary', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'tk-expo-driver-'));
  const db = createSqliteDatabase(createExpoSqliteOpener(openFixture, { name: 'fixture.db', directory }));
  try {
    await assert.rejects(db.write(async s => {
      await s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['a', 'Fixture', 'cash', 'INR', 'active']);
      await s.run('INSERT INTO ledger_entries VALUES (?,?,?,?,?)', ['entry', 'missing', 'a', 'INR', 100]);
    }), error => error instanceof SqliteFoundationError && error.code === 'statement');
    assert.equal((await db.read(s => s.first<{ n: number }>('SELECT count(*) AS n FROM accounts', [])))?.n, 0);
    assert.equal((await db.read(s => s.first<{ foreign_keys: number }>('PRAGMA foreign_keys', [])))?.foreign_keys, 1);
  } finally { await db.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('invalid locations fail before native opening', () => {
  for (const name of ['', ' ', '.', '..', '../fixture.db', 'a\\b', ':memory:', 'a\0b']) {
    assert.throws(() => createExpoSqliteOpener(openFixture, { name, directory: '/fixture' }), /Invalid SQLite location/);
  }
  assert.throws(() => createExpoSqliteOpener(openFixture, { name: 'fixture.db', directory: '' }), /Invalid SQLite location/);
});

test('native open error is redacted by the manager', async () => {
  const db = createSqliteDatabase(createExpoSqliteOpener(async () => { throw new Error('private path'); }, { name: 'fixture.db', directory: '/fixture' }));
  await assert.rejects(db.initialize(), error => error instanceof SqliteFoundationError && error.code === 'initialization' && !error.message.includes('private path'));
});
