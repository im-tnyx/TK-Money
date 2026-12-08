import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue, type WriteSession } from '../../src/data/sqlite/database';
import { ACCOUNT_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/account-journal-migrations';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const memory = () => createSqliteDatabase(async () => driver(':memory:'), ACCOUNT_JOURNAL_MIGRATIONS);
const version = (db: Database) => db.read(async s => (await s.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version);
const count = (db: Database, table: string) => db.read(async s => (await s.first<{ n: number }>('SELECT count(*) AS n FROM ' + table, []))?.n);
const objects = (db: Database) => db.read(s => s.all<{ name: string }>('SELECT name FROM sqlite_schema ORDER BY name', []));
const cash = (id: string, zero = false): CashCreateCommand => ({ kind: 'cash', name: 'Synthetic Cash', currency: 'INR', openingAmount: zero ? '0.00' : '12.50',
  effectiveDate: '2026-12-08', operationKey: 'create:' + id, accountId: id, opening: zero ? null : { eventId: 'event:' + id,
    entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' } });
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-account-v3-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const financialRows = (db: Database) => db.read(async s => Promise.all(
  ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations'].map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
const account = (s: WriteSession, id: string, kind: string) => s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', [id, 'Synthetic', kind, 'INR', 'active']);
const mode = (s: WriteSession, id: string, owner: string, kind: string, position: number) =>
  s.run('INSERT INTO bank_payment_modes VALUES (?,?,?,?,?,?)', [id, owner, 'bank', kind, 'Nickname', position]);

test('isolated fresh V3 uses unchanged V1/V2 migration objects and one shared slot', async () => {
  const db = memory();
  try {
    assert.deepEqual(ACCOUNT_JOURNAL_MIGRATIONS.slice(0, 2), CASH_JOURNAL_MIGRATIONS);
    assert.equal(await version(db), 3);
    const names = (await objects(db)).map(x => x.name);
    for (const name of ['pending_account_create', 'bank_payment_modes', 'bank_create_evidence']) assert.ok(names.includes(name));
    assert.ok(!names.includes('pending_cash_create'));
    assert.ok(!names.includes('account_v3_empty_cash_guard'));
    assert.deepEqual(await db.read(s => s.all('PRAGMA foreign_key_check', [])), []);
    assert.equal(await count(db, 'pending_account_create'), 0);
  } finally { await db.close(); }
});

test('isolated empty V2 upgrade preserves exact Cash accounts, archived history and v1 receipts', async () => fixture(async path => {
  const v2 = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const v3 = createSqliteDatabase(async () => driver(path), ACCOUNT_JOURNAL_MIGRATIONS);
  try {
    const journal = createCashJournal(v2);
    for (const cmd of [cash('positive'), cash('zero', true)]) { await journal.stage(cmd); await journal.commit(cmd); await journal.acknowledge(cmd); }
    await journal.manage({ kind: 'cash.rename', accountId: 'positive', expectedName: 'Synthetic Cash', name: 'Renamed' });
    await journal.manage({ kind: 'cash.archive', accountId: 'zero', expectedName: 'Synthetic Cash' });
    const before = await financialRows(v2);
    await v2.close();
    assert.equal(await version(v3), 3);
    assert.deepEqual(await financialRows(v3), before);
    await v3.close();
    await assert.rejects(v2.initialize());
    assert.deepEqual(await financialRows(v3), before);
  } finally { await v2.close(); await v3.close(); }
}));

for (const phase of ['prepared', 'committed'] as const) {
  test('V3 DDL refuses live V2 ' + phase + ' slot and preserves explicit recovery', async () => fixture(async path => {
    const v2 = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
    const v3 = createSqliteDatabase(async () => driver(path), ACCOUNT_JOURNAL_MIGRATIONS);
    const cmd = cash('pending'); const journal = createCashJournal(v2);
    try {
      await journal.stage(cmd);
      if (phase === 'committed') await journal.commit(cmd);
      const prior = await journal.inspect();
      const rows = await financialRows(v2);
      const slot = await v2.read(s => s.all('SELECT * FROM pending_cash_create', []));
      await v2.close();
      await assert.rejects(v3.initialize());
      assert.equal(await version(v2), 2);
      assert.deepEqual(await financialRows(v2), rows);
      assert.deepEqual(await v2.read(s => s.all('SELECT * FROM pending_cash_create', [])), slot);
      assert.deepEqual(await journal.inspect(), prior);
      assert.ok(!(await objects(v2)).some(x => x.name === 'pending_account_create'));
      if (phase === 'prepared') await journal.cancel(cmd); else await journal.acknowledge(cmd);
      await v2.close();
      assert.equal(await version(v3), 3);
      assert.deepEqual(await financialRows(v3), rows);
    } finally { await v2.close(); await v3.close(); }
  }));
}

test('DDL failure after replacement rolls back all changes and keeps old schema/version', async () => fixture(async path => {
  const v2 = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const broken = ACCOUNT_JOURNAL_MIGRATIONS.map(m => m.version === 3 ? { ...m, sql: m.sql + '\nSELECT * FROM missing_fixture_table;' } : m);
  const v3 = createSqliteDatabase(async () => driver(path), broken);
  try {
    const journal = createCashJournal(v2); const cmd = cash('old', true);
    await journal.stage(cmd); await journal.commit(cmd); await journal.acknowledge(cmd);
    const rows = await financialRows(v2); const names = await objects(v2);
    await v2.close();
    await assert.rejects(v3.initialize());
    assert.equal(await version(v2), 2);
    assert.deepEqual(await financialRows(v2), rows);
    assert.deepEqual(await objects(v2), names);
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
  } finally { await v2.close(); await v3.close(); }
}));

test('Bank-only mode FK, distinct identity/order and per-kind insert/update caps reject invalid rows', async () => {
  const db = memory();
  try {
    await db.write(async s => {
      await account(s, 'b', 'bank'); await account(s, 'c', 'cash');
      for (let i = 0; i < 3; i++) await mode(s, 'upi:' + i, 'b', 'upi', i);
      await mode(s, 'card', 'b', 'debitCard', 3);
    });
    for (const [id, owner, kind, pos] of [['extra', 'b', 'upi', 4], ['wrong-owner', 'c', 'debitCard', 0],
      ['missing', 'missing', 'debitCard', 0], ['card', 'b', 'debitCard', 4], ['duplicate-pos', 'b', 'debitCard', 0],
      ['bad-kind', 'b', 'unknown', 4], ['bad-pos', 'b', 'cheque', 8]] as const) {
      await assert.rejects(db.write(s => mode(s, id, owner, kind, pos)));
    }
    await assert.rejects(db.write(s => s.run("UPDATE bank_payment_modes SET kind='upi' WHERE mode_id='card'", [])));
    await assert.rejects(db.write(s => s.run("UPDATE bank_payment_modes SET mode_id='changed' WHERE mode_id='card'", [])));
    assert.equal(await count(db, 'bank_payment_modes'), 4);
  } finally { await db.close(); }
});

test('shared singleton binds kind/version and phase/result owner; cannot hold Cash and Bank together', async () => {
  const db = memory();
  try {
    await db.write(async s => { await account(s, 'b', 'bank'); await account(s, 'c', 'cash'); });
    const insert = (kind: string, payloadVersion: number, phase: string, result: string | null, slotId = 1) => db.write(s =>
      s.run('INSERT INTO pending_account_create VALUES (?,?,?,?,?,?,?,?,?)', [slotId, 2, kind, 'key:' + kind, '{}', payloadVersion, '{}', phase, result]));
    for (const args of [['bank', 1, 'prepared', null], ['cash', 2, 'prepared', null], ['wallet', 2, 'prepared', null],
      ['bank', 2, 'prepared', 'b'], ['bank', 2, 'committed', null], ['bank', 2, 'committed', 'c']] as const) await assert.rejects(insert(args[0], args[1], args[2], args[3]));
    await insert('bank', 2, 'prepared', null);
    await assert.rejects(insert('cash', 1, 'prepared', null));
    await assert.rejects(insert('cash', 1, 'prepared', null, 2));
    await db.write(s => s.run("UPDATE pending_account_create SET phase='committed',result_account_id='b'", []));
    assert.equal(await count(db, 'pending_account_create'), 1);
  } finally { await db.close(); }
});

test('Bank evidence requires Bank v2 receipt and rejects ordinary mutation/deletion', async () => {
  const db = memory();
  try {
    await db.write(async s => {
      await account(s, 'b', 'bank'); await account(s, 'c', 'cash');
      await s.run('INSERT INTO account_create_operations VALUES (?,?,?,?)', ['bank-key', 2, '{}', 'b']);
      await s.run('INSERT INTO account_create_operations VALUES (?,?,?,?)', ['cash-key', 1, '{}', 'c']);
    });
    for (const key of ['cash-key', 'missing']) await assert.rejects(db.write(s => s.run('INSERT INTO bank_create_evidence VALUES (?,?)', [key, '{}'])));
    await db.write(s => s.run('INSERT INTO bank_create_evidence VALUES (?,?)', ['bank-key', '{}']));
    for (const sql of ["UPDATE bank_create_evidence SET command_json='changed'", 'DELETE FROM bank_create_evidence',
      "UPDATE account_create_operations SET canonical_payload='changed' WHERE operation_key='bank-key'",
      "DELETE FROM account_create_operations WHERE operation_key='bank-key'"]) await assert.rejects(db.write(s => s.run(sql, [])));
    assert.equal(await count(db, 'bank_create_evidence'), 1);
    assert.equal(await count(db, 'account_create_operations'), 2);
  } finally { await db.close(); }
});
