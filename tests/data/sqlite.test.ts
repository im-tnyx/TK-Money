import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue, type WriteSession } from '../../src/data/sqlite/database';
import { INITIAL_MIGRATIONS } from '../../src/data/sqlite/schema';
import { paymentReminderSessionVersion, withPaymentReminderSession } from '../../src/data/sqlite/payment-reminder-session';

function adapter(db: DatabaseSync): SqliteDriver {
  return {
    exec: async (sql) => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    close: async () => { db.close(); },
  };
}
const open = async () => adapter(new DatabaseSync(':memory:'));
const account = (s: WriteSession, id = 'a') => s.run('INSERT INTO accounts VALUES (?, ?, ?, ?, ?)', [id, 'Fixture', 'cash', 'INR', 'active']);
const event = (s: WriteSession) => s.run('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)', ['e', 'opening', '2026-12-07', '2026-12-07T00:00:00.000Z', 'event-key']);
const entry = (s: WriteSession, currency = 'INR', amount = 100) => s.run('INSERT INTO ledger_entries VALUES (?,?,?,?,?)', ['entry', 'e', 'a', currency, amount]);
const operation = (s: WriteSession, key = 'create-key') => s.run('INSERT INTO account_create_operations VALUES (?,?,?,?)', [key, 1, '{}', 'a']);
const count = (db: ReturnType<typeof createSqliteDatabase>, table: string) => db.read(s => s.first<{ n: number }>(`SELECT count(*) AS n FROM ${table}`, []));
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;

test('fresh schema, verified foreign keys, single opening and no mutable balance', async () => {
  let opened = 0;
  const db = createSqliteDatabase(async () => { opened++; return open(); });
  await Promise.all([db.initialize(), db.initialize(), db.initialize()]);
  assert.equal(opened, 1);
  assert.equal((await db.read(s => s.first<{ user_version: number }>('PRAGMA user_version', [])))?.user_version, 1);
  assert.equal((await db.read(s => s.first<{ foreign_keys: number }>('PRAGMA foreign_keys', [])))?.foreign_keys, 1);
  const fields = await db.read(s => s.all<{ name: string }>('PRAGMA table_info(accounts)', []));
  assert.deepEqual(fields.map(x => x.name), ['id', 'name', 'type', 'currency', 'status']);
  await db.close();
});

test('atomic opening and zero-opening operation records survive reopen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-sqlite-'));
  const path = join(dir, 'fixture.db');
  const db = createSqliteDatabase(async () => adapter(new DatabaseSync(path)));
  try {
    await db.write(async s => { await account(s); await event(s); await entry(s); await operation(s); });
    await db.write(async s => { await account(s, 'zero'); await s.run('INSERT INTO account_create_operations VALUES (?,?,?,?)', ['zero-key', 1, '{}', 'zero']); });
    await db.close();
    assert.equal((await count(db, 'accounts'))?.n, 2);
    assert.equal((await count(db, 'ledger_entries'))?.n, 1);
    assert.equal((await count(db, 'account_create_operations'))?.n, 2);
  } finally { await db.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('foreign key, currency and safe integer constraints roll back entire write', async () => {
  const db = createSqliteDatabase(open);
  for (const [currency, amount] of [['USD', 100], ['INR', 0], ['INR', 9007199254740992], ['INR', 1.5]] as const) {
    await assert.rejects(db.write(async s => { await account(s); await event(s); await entry(s, currency, amount); }), code('statement'));
    assert.equal((await count(db, 'accounts'))?.n, 0);
    assert.equal((await count(db, 'ledger_events'))?.n, 0);
  }
  await assert.rejects(db.write(async s => { await entry(s); }), code('statement'));
  await db.close();
});

test('duplicate operation and swallowed SQL failure cannot commit partial writes', async () => {
  const db = createSqliteDatabase(open);
  await db.write(async s => { await account(s); await operation(s); });
  await assert.rejects(db.write(async s => {
    await account(s, 'second');
    try { await s.run('INSERT INTO account_create_operations VALUES (?,?,?,?)', ['create-key', 1, '{}', 'second']); } catch { /* caller cannot suppress rollback */ }
  }), code('statement'));
  assert.equal((await count(db, 'accounts'))?.n, 1);
  await db.close();
});

test('queued writes and reads cannot observe partial state; escaped session rejects', async () => {
  const db = createSqliteDatabase(open);
  let leaked: WriteSession | undefined;
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const begun = new Promise<void>(resolve => { started = resolve; });
  const first = db.write(async s => { leaked = s; await account(s); started(); await gate; await event(s); await entry(s); });
  await begun;
  const read = count(db, 'ledger_entries');
  const second = db.write(async s => { await account(s, 'b'); });
  release();
  await first;
  assert.equal((await read)?.n, 1);
  await second;
  assert.equal((await count(db, 'accounts'))?.n, 2);
  await assert.rejects(leaked!.run('DELETE FROM accounts', []), code('closed-session'));
  await db.close();
});

test('failed later migration rolls back DDL and version; valid upgrade succeeds', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-sqlite-'));
  const path = join(dir, 'fixture.db');
  const opener = async () => adapter(new DatabaseSync(path));
  try {
    const v1 = createSqliteDatabase(opener);
    await v1.initialize(); await v1.close();
    const broken = createSqliteDatabase(opener, [...INITIAL_MIGRATIONS, { version: 2, sql: 'CREATE TABLE later(id INTEGER); INVALID SQL;' }]);
    await assert.rejects(broken.initialize(), code('transaction'));
    const check = createSqliteDatabase(opener);
    assert.equal((await check.read(s => s.first<{ user_version: number }>('PRAGMA user_version', [])))?.user_version, 1);
    assert.equal(await check.read(s => s.first("SELECT name FROM sqlite_schema WHERE name='later'", [])), null);
    await check.close();
    const upgrade = createSqliteDatabase(opener, [...INITIAL_MIGRATIONS, { version: 2, sql: 'CREATE TABLE later(id INTEGER) STRICT;' }]);
    await upgrade.initialize();
    assert.equal((await upgrade.read(s => s.first<{ user_version: number }>('PRAGMA user_version', [])))?.user_version, 2);
    await upgrade.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('unknown newer or unversioned nonempty databases fail closed', async () => {
  for (const sql of ['PRAGMA user_version = 99', 'CREATE TABLE unknown(id TEXT)']) {
    const db = createSqliteDatabase(async () => { const raw = new DatabaseSync(':memory:'); raw.exec(sql); return adapter(raw); });
    await assert.rejects(db.initialize(), code('unsupported-schema'));
  }
});

test('rollback failure poisons connection and prevents automatic retry', async () => {
  let opened = 0;
  const db = createSqliteDatabase(async () => {
    opened++;
    const driver = await open();
    return { ...driver, exec: async sql => { if (sql === 'ROLLBACK') throw Error('fixture'); await driver.exec(sql); } };
  });
  await assert.rejects(db.write(async s => { await account(s); throw Error('fixture'); }), code('rollback'));
  await assert.rejects(db.initialize(), code('unusable'));
  assert.equal(opened, 1);
});

test('failed close preserves the uncertain rollback outcome and prevents reopening', async () => {
  let opens = 0, closes = 0;
  const db = createSqliteDatabase(async () => {
    opens++;
    const driver = await open();
    return {
      ...driver,
      async exec(sql) { if (sql === 'ROLLBACK') throw Error('synthetic rollback failure'); await driver.exec(sql); },
      async close() { closes++; await driver.close(); throw Error('synthetic close failure'); },
    };
  });
  await assert.rejects(db.write(async s => { await account(s); throw Error('synthetic write interruption'); }), code('rollback'));
  await assert.rejects(db.initialize(), code('unusable'));
  assert.equal(opens, 1);
  assert.equal(closes, 1);
});

test('nested reminder sessions retain the verified outer scope through success and failure', async () => {
  const db = createSqliteDatabase(open);
  const verify = async () => {};
  try {
    await db.read(session => withPaymentReminderSession(session, verify, async scoped => {
      assert.equal(paymentReminderSessionVersion(scoped), 13);
      await withPaymentReminderSession(scoped, verify, async nested => {
        assert.equal(paymentReminderSessionVersion(nested), 13);
      }, 13);
      await assert.rejects(withPaymentReminderSession(scoped, verify, async () => { throw Error('synthetic nested failure'); }, 13));
      await assert.rejects(withPaymentReminderSession(scoped, verify, async () => {}, 12), /Conflicting/);
      assert.equal(paymentReminderSessionVersion(scoped), 13);
    }, 13).then(() => { assert.equal(paymentReminderSessionVersion(session), null); }));
  } finally { await db.close(); }
});
