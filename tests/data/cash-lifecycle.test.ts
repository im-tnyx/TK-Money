import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../src/domain/accounts/cash/lifecycle-command';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    close: async () => { db.close(); } };
}
const create = (id = 'a', amount = '0'): CashCreateCommand => ({ kind: 'cash', name: 'Fixture', currency: 'INR', openingAmount: amount,
  effectiveDate: '2026-12-07', operationKey: 'create-' + id, accountId: id, opening: amount === '0' ? null : {
    eventId: 'open-' + id, entryId: 'entry-' + id, operationKey: 'opening-' + id, recordedAt: '2026-12-07T12:00:00.000Z' } });
const rename = (name = 'Renamed', accountId = 'a', expectedName = 'Fixture'): CashLifecycleCommand => ({ kind: 'cash.rename', accountId, expectedName, name });
const archive = (accountId = 'a', expectedName = 'Fixture'): CashLifecycleCommand => ({ kind: 'cash.archive', accountId, expectedName });
const dbMemory = () => createSqliteDatabase(async () => driver(':memory:'));
async function preservedHistory(db: ReturnType<typeof createSqliteDatabase>) {
  return db.read(async s => Promise.all(['ledger_events', 'ledger_entries', 'account_create_operations'].map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
}
async function expenseFixture(db: ReturnType<typeof createSqliteDatabase>, accountId: string, amount: number) {
  await db.write(async s => {
    await s.run('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)', ['expense-' + accountId, 'expense', '2026-12-07', '2026-12-07T13:00:00.000Z', 'expense-key-' + accountId]);
    await s.run('INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)', ['expense-entry-' + accountId, 'expense-' + accountId, accountId, 'INR', -amount]);
  });
}

test('strict Cash lifecycle commands reject foreign groups, immutable fields and invalid names', () => {
  assert.deepEqual(prepareCashLifecycle(rename(' Renamed ')), rename());
  for (const value of [{ ...rename(), kind: 'bank.rename' }, { ...archive(), balance: 0 }, { ...rename(), currency: 'USD' },
    { ...rename(), type: 'wallet' }, { ...rename(), openingAmount: '0' }, { ...archive(), status: 'active' },
    { ...rename(), name: ' ' }, { ...archive(), expectedName: ' Fixture ' }, { ...archive(), accountId: '' }, null]) {
    assert.throws(() => prepareCashLifecycle(value));
  }
});

test('rename updates only name, preserves ledger and creation replay, survives reopen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-cash-lifecycle-'));
  const db = createSqliteDatabase(async () => driver(join(dir, 'fixture.db')));
  const repo = createCashRepository(db);
  try {
    const original = create('a', '12.50'); await repo.create(original);
    const history = await preservedHistory(db);
    const result = await repo.manage(rename(' Renamed '));
    assert.deepEqual(result, { status: 'updated', account: { id: 'a', name: 'Renamed', type: 'cash', currency: 'INR', status: 'active' } });
    assert.equal((await repo.manage(rename('Renamed', 'a', 'Renamed'))).status, 'unchanged');
    assert.deepEqual(await repo.manage(rename('Stale')), { status: 'stale' });
    await db.close();
    assert.equal((await repo.list())[0].balance.minorUnits, 1250);
    assert.equal((await repo.list())[0].account.name, 'Renamed');
    assert.deepEqual(await preservedHistory(db), history);
    assert.deepEqual(await repo.create(original), { status: 'replayed', accountId: 'a' });
  } finally { await db.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('zero-balance archive with real history preserves all entries and creation replay', async () => {
  const db = dbMemory(); const repo = createCashRepository(db);
  try {
    const original = create('a', '12.50'); await repo.create(original); await expenseFixture(db, 'a', 1250);
    const history = await preservedHistory(db);
    assert.equal((await repo.manage(archive())).status, 'updated');
    assert.deepEqual((await repo.list())[0], { account: { id: 'a', name: 'Fixture', type: 'cash', currency: 'INR', status: 'archived' }, balance: { currency: 'INR', minorUnits: 0 } });
    assert.deepEqual(await preservedHistory(db), history);
    assert.deepEqual(await repo.create(original), { status: 'replayed', accountId: 'a' });
    assert.deepEqual(await repo.manage(rename()), { status: 'archived' });
    assert.deepEqual(await repo.manage(archive()), { status: 'archived' });
  } finally { await db.close(); }
});

test('positive and negative balances reject archive, even with stale UI assumptions', async () => {
  const db = dbMemory(); const repo = createCashRepository(db);
  try {
    await repo.create(create('a', '1')); await repo.create(create('b'));
    await expenseFixture(db, 'b', 100);
    const history = await preservedHistory(db);
    assert.deepEqual(await repo.manage(archive('a')), { status: 'nonzero-balance' });
    assert.deepEqual(await repo.manage(archive('b')), { status: 'nonzero-balance' });
    assert.deepEqual((await repo.list()).map(row => [row.account.status, row.balance.minorUnits]), [['active', 100], ['active', -100]]);
    assert.deepEqual(await preservedHistory(db), history);
  } finally { await db.close(); }
});

test('concurrent stale rename or archive cannot overwrite a committed rename', async () => {
  const db = dbMemory(); const repo = createCashRepository(db);
  try {
    await repo.create(create());
    const results = await Promise.all([repo.manage(rename('First')), repo.manage(rename('Second')), repo.manage(archive())]);
    assert.deepEqual(results.map(result => result.status), ['updated', 'stale', 'stale']);
    assert.equal((await repo.manage(archive('a', 'First'))).status, 'updated');
    assert.deepEqual(await repo.manage(rename('Late', 'a', 'First')), { status: 'archived' });
  } finally { await db.close(); }
});

test('Cash commands cannot update Bank or Wallet and missing targets return not-found', async () => {
  const db = dbMemory(); const repo = createCashRepository(db);
  try {
    await db.write(async s => { for (const type of ['bank', 'wallet']) await s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', [type, 'Fixture', type, 'USD', 'active']); });
    for (const type of ['bank', 'wallet']) {
      assert.deepEqual(await repo.manage(rename('Foreign', type)), { status: 'wrong-type' });
      assert.deepEqual(await repo.manage(archive(type)), { status: 'wrong-type' });
    }
    assert.deepEqual(await repo.manage(archive('missing')), { status: 'not-found' });
    const rows = await db.read(s => s.all<{name: string; status: string}>('SELECT name,status FROM accounts', []));
    assert.deepEqual(rows.map(r => [r.name, r.status]), [['Fixture', 'active'], ['Fixture', 'active']]);
  } finally { await db.close(); }
});

test('failed update rolls back both rename and archive, with no ledger changes', async () => {
  const db = createSqliteDatabase(async () => { const base = driver(':memory:'); return { ...base, run: async (sql, params) => {
    const result = await base.run(sql, params); if (sql.startsWith('UPDATE accounts')) throw Error('fixture update failure'); return result;
  } }; });
  const repo = createCashRepository(db);
  try {
    await repo.create(create()); const history = await preservedHistory(db);
    await assert.rejects(repo.manage(rename())); await assert.rejects(repo.manage(archive()));
    assert.deepEqual((await repo.list())[0].account, { id: 'a', name: 'Fixture', type: 'cash', currency: 'INR', status: 'active' });
    assert.deepEqual(await preservedHistory(db), history);
  } finally { await db.close(); }
});

test('corrupt or unsupported history fails closed before metadata writes', async () => {
  const db = dbMemory(); const repo = createCashRepository(db);
  try {
    await repo.create(create());
    await db.write(s => s.run('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)', ['bad', 'opening', '2026-12-07', '2026-12-07T12:00:00.000Z', 'bad-key']));
    await assert.rejects(repo.manage(rename())); await assert.rejects(repo.manage(archive()));
    await db.write(async s => { await s.run('DELETE FROM ledger_events WHERE id=?', ['bad']); await s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['card', 'Fixture', 'credit-card', 'INR', 'active']); });
    await assert.rejects(repo.manage(rename())); await assert.rejects(repo.manage(archive()));
    const row = await db.read(s => s.first<{ name: string; status: string }>('SELECT name,status FROM accounts WHERE id=?', ['a']));
    assert.equal(row?.name, 'Fixture'); assert.equal(row?.status, 'active');
  } finally { await db.close(); }
});

test('new rename admission rejects 31 characters before changing any stored history', async () => {
  const db = dbMemory(); const repo = createCashRepository(db); const max = 'r'.repeat(30);
  try {
    await repo.create(create('a', '12.50'));
    const history = await preservedHistory(db);
    await assert.rejects(repo.manage(rename(max + 'x')), /maximum 30/);
    assert.equal((await repo.list())[0].account.name, 'Fixture');
    assert.equal((await repo.manage(rename(max))).status, 'updated');
    assert.equal((await repo.list())[0].account.name, max);
    assert.deepEqual(await preservedHistory(db), history);
  } finally { await db.close(); }
});
