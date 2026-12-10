import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { readCashAccountHistory } from '../../src/data/accounts/cash-history';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { createMoney, type Money } from '../../src/domain/money/money';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { buildAccountDetail, parseAccountDetailTarget } from '../../src/features/accounts/account-detail-model';
import { formatExactAccountAmount } from '../../src/features/accounts/account-overview';
import { sampleAccountHistory, sampleAccountOverview } from '../../src/features/accounts/account-overview-preview';
import type { AccountHistory } from '../../src/features/accounts/application/account-history';
import { createAccountsRoot } from '../../src/platform/accounts/accounts-root';

const format = (money: Money) => formatExactAccountAmount(money, { grouping: 'indian', position: 'none', symbol: '' });
function driver(): SqliteDriver {
  const db = new DatabaseSync(':memory:');
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
const command = (id: string, zero = false): CashCreateCommand => ({ kind: 'cash', accountId: id, name: 'Same Name', currency: 'INR', openingAmount: zero ? '0' : '100.00',
  effectiveDate: '2026-12-05', operationKey: 'create-' + id, opening: zero ? null : { eventId: 'open-' + id, entryId: 'opening-' + id, operationKey: 'opening-' + id, recordedAt: '2026-12-05T07:00:00.000Z' } });
const fixture = () => sampleAccountHistory('sample-0')!;

test('all six sample groups resolve by ID and reconcile to the same overview balance', () => {
  const samples = sampleAccountOverview();
  assert.equal(samples.length, 7);
  for (const row of samples) {
    const history = sampleAccountHistory(row.account.id)!;
    const model = buildAccountDetail(row.account.id, history, format);
    assert.equal(model.name, row.account.name);
    assert.equal(model.balance, format(row.balance));
    assert.deepEqual(model.days.map(day => day.date), ['2026-12-07', '2026-12-05']);
    assert.equal(model.days[0].rows.length, 2);
    assert.equal(model.days[0].deposit, 'INR 150.00');
    assert.equal(model.days[0].withdraw, 'INR 50.00');
    assert.ok(history.movements.every(entry => entry.accountId === row.account.id));
  }
  assert.equal(sampleAccountHistory('unknown'), null);
});

test('route params reject arrays, control characters, wrong sources and missing identity', () => {
  assert.deepEqual(parseAccountDetailTarget('cash-1', 'saved'), { accountId: 'cash-1', source: 'saved' });
  assert.deepEqual(parseAccountDetailTarget('sample-0', 'sample'), { accountId: 'sample-0', source: 'sample' });
  for (const [id, source] of [[undefined,'saved'], [['a','b'],'saved'], ['a',['saved']], ['','sample'], [' a','saved'], ['a\n','saved'], ['a','live'], ['a',undefined]]) assert.equal(parseAccountDetailTarget(id, source), null);
});

test('day grouping uses effective date not UTC recorded date and deterministic order', () => {
  const input = fixture();
  const movements = [...input.movements].reverse().map(row => ({ ...row, recordedAt: '2026-12-08T00:00:00.000Z' }));
  const model = buildAccountDetail(input.account.id, { ...input, movements }, format);
  assert.deepEqual(model.days.map(day => day.date), ['2026-12-07','2026-12-05']);
  assert.deepEqual(model.days[0].rows.map(row => row.label), ['Transfer Out','Transfer In']);
  assert.equal(model.balance, 'INR 2,500.00');
  assert.equal(model.deposit, 'INR 2,550.00'); assert.equal(model.withdraw, 'INR 50.00');
});

test('reject cross-account or duplicate movement, currency mismatch, invalid dates, zero entry and inconsistent balance', () => {
  const history = fixture(); const entry = history.movements[0];
  const invalid: AccountHistory[] = [
    { ...history, balance: createMoney('INR', 999) }, { ...history, balance: createMoney('USD', history.balance.minorUnits) },
    { ...history, movements: [...history.movements, entry] },
    ...[{ ...entry, accountId: 'other' }, { ...entry, money: createMoney('USD', 1) }, { ...entry, money: createMoney('INR', 0) }, { ...entry, effectiveDate: '2026-02-30' }, { ...entry, recordedAt: '2026-12-07T25:00:00.000Z' }].map(bad => ({ ...history, movements: [bad, ...history.movements.slice(1)] })),
    { ...history, account: { ...history.account, status: 'archived' } },
  ];
  for (const item of invalid) assert.throws(() => buildAccountDetail(history.account.id, item, format));
  assert.throws(() => buildAccountDetail('another', history, format));
});

test('known zero history is empty, not unavailable; unsafe gross totals fail closed', () => {
  const h = fixture();
  const zero = buildAccountDetail(h.account.id, { ...h, balance: createMoney('INR', 0), movements: [] }, format, '2026-12');
  assert.deepEqual(zero, { accountId: h.account.id, accountType: h.account.type, name: h.account.name, currency: 'INR', deposit: 'INR 0.00', withdraw: 'INR 0.00', balance: 'INR 0.00', monthly: { month: '2026-12', deposit: 'INR 0.00', withdraw: 'INR 0.00', total: 'INR 0.00' }, creditCard: null, days: [] });
  const entry = h.movements[0];
  assert.throws(() => buildAccountDetail(h.account.id, { ...h, balance: createMoney('INR', 0), movements: [
    { ...entry, money: createMoney('INR', Number.MAX_SAFE_INTEGER) }, { ...entry, id: 'next', money: createMoney('INR', 1) }, { ...entry, id: 'offset', money: createMoney('INR', -Number.MAX_SAFE_INTEGER) }, { ...entry, id: 'offset2', money: createMoney('INR', -1) },
  ] }, format));
});

test('real SQLite filters exact account ID, transfer and reversal sides, and matches list balance', async () => {
  const db = createSqliteDatabase(async () => driver()); const repo = createCashRepository(db);
  try {
    await repo.create(command('a')); await repo.create(command('b')); await repo.create(command('zero', true));
    await db.write(async s => {
      const event = 'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key,original_event_id) VALUES (?,?,?,?,?,?)';
      const entry = 'INSERT INTO ledger_entries VALUES (?,?,?,?,?)';
      await s.run(event, ['transfer','transfer','2026-12-06','2026-12-07T18:00:00.000Z','key-transfer',null]);
      await s.run(entry, ['t-a','transfer','a','INR',-2000]); await s.run(entry, ['t-b','transfer','b','INR',2000]);
      await s.run(event, ['expense','expense','2026-12-06','2026-12-07T19:00:00.000Z','key-expense',null]);
      await s.run(entry, ['e-a','expense','a','INR',-500]);
      await s.run(event, ['reversal','reversal','2026-12-07','2026-12-07T20:00:00.000Z','key-reversal','expense']);
      await s.run(entry, ['r-a','reversal','a','INR',500]);
    });
    const a = (await readCashAccountHistory(db, 'a'))!;
    const b = (await readCashAccountHistory(db, 'b'))!;
    const view = buildAccountDetail('a', a, format);
    assert.equal(a.account.name, b.account.name);
    assert.deepEqual(view.days.map(day => day.date), ['2026-12-07','2026-12-06','2026-12-05']);
    assert.deepEqual(view.days[1].rows.map(row => row.id), ['e-a','t-a']);
    assert.equal(view.days[1].withdraw, 'INR 25.00');
    assert.equal(view.days[0].deposit, 'INR 5.00');
    assert.equal(view.deposit, 'INR 105.00'); assert.equal(view.withdraw, 'INR 25.00'); assert.equal(view.balance, 'INR 80.00');
    assert.deepEqual(b.movements.map(x => x.id), ['opening-b','t-b']);
    assert.equal(buildAccountDetail('b', b, format).balance, 'INR 120.00');
    assert.equal((await repo.list()).find(row => row.account.id === 'a')?.balance.minorUnits, a.balance.minorUnits);
    assert.equal((await readCashAccountHistory(db, 'zero'))?.movements.length, 0);
    await repo.manage({ kind: 'cash.archive', accountId: 'zero', expectedName: 'Same Name' });
    assert.equal(await readCashAccountHistory(db, 'zero'), null); assert.equal(await readCashAccountHistory(db, 'missing'), null);
    await assert.rejects(readCashAccountHistory(db, ['a']));
    await db.write(s => s.run('UPDATE ledger_entries SET minor_units=? WHERE id=?', [-600, 'r-a']));
    await assert.rejects(readCashAccountHistory(db, 'a'));
  } finally { await db.close(); }
});

test('v2 journal history is visible only after the financial commit, with no new posting', async () => {
  const db = createSqliteDatabase(async () => driver(), CASH_JOURNAL_MIGRATIONS);
  try {
    const journal = createCashJournal(db); const input = command('a'); await journal.stage(input);
    assert.equal(await readCashAccountHistory(db, 'a'), null);
    await journal.commit(input); const h = (await readCashAccountHistory(db, 'a'))!;
    assert.equal(buildAccountDetail('a', h, format).balance, 'INR 100.00');
    assert.equal((await journal.inspect()).status, 'committed');
    await journal.acknowledge(input); assert.equal((await journal.inspect()).status, 'empty');
    assert.deepEqual(await readCashAccountHistory(db, 'a'), h);
  } finally { await db.close(); }
});

test('root guards detail reads and refuses closing while a read is in flight', async () => {
  const blocked = createAccountsRoot(null); await assert.rejects(blocked.readCashHistory('a'));
  let opens = 0;
  const db = createSqliteDatabase(async () => { opens++; return driver(); });
  const root = createAccountsRoot(() => db);
  await assert.rejects(root.readCashHistory('a'));
  try {
    await root.initialize(); await createCashRepository(db).create(command('a'));
    const read = root.readCashHistory('a'); assert.equal(await root.close(), false);
    assert.equal((await read)?.balance.minorUnits, 10000); assert.equal(await root.close(), true);
    await assert.rejects(root.readCashHistory('a')); assert.equal(opens, 1);
  } finally { await root.close(); }
});

test('selecting a civil month updates only monthly posted flows, not current balance or full verified history', () => {
  const h = fixture();
  const december = buildAccountDetail(h.account.id, h, format, '2026-12');
  const november = buildAccountDetail(h.account.id, h, format, '2026-11');
  assert.deepEqual(december.monthly, { month: '2026-12', deposit: 'INR 150.00', withdraw: 'INR 50.00', total: 'INR 100.00' });
  assert.deepEqual(november.monthly, { month: '2026-11', deposit: 'INR 0.00', withdraw: 'INR 0.00', total: 'INR 0.00' });
  assert.equal(december.balance, november.balance);
  assert.equal(december.deposit, november.deposit);
  assert.equal(december.withdraw, november.withdraw);
  assert.deepEqual(december.days, november.days);
  assert.throws(() => buildAccountDetail(h.account.id, h, format, '2026-13'));
});
