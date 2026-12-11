import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { CashLifecycleCommand } from '../../src/domain/accounts/cash/lifecycle-command';
import type { PostingCurrency } from '../../src/domain/money/currency';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashAccountRow, CashLifecycleResult } from '../../src/features/accounts/application/cash-repository';
import { buildCashListModel } from '../../src/features/accounts/groups/cash/cash-list-model';
import { createCashListController } from '../../src/features/accounts/groups/cash/cash-list-controller';
import { createCashSaveController } from '../../src/features/accounts/groups/cash/cash-save-controller';
import type { CashFormContext } from '../../src/features/accounts/groups/cash/cash-form';

const row = (id = 'a', minorUnits = 0, currency: PostingCurrency = 'INR', status: 'active' | 'archived' = 'active'): CashAccountRow => ({
  account: { id, name: 'Fixture', type: 'cash', currency, status }, balance: { currency, minorUnits },
});
const rename: CashLifecycleCommand = { kind: 'cash.rename', accountId: 'a', expectedName: 'Fixture', name: 'Renamed' };
const archive: CashLifecycleCommand = { kind: 'cash.archive', accountId: 'a', expectedName: 'Fixture' };
const updated: CashLifecycleResult = { status: 'updated', account: { ...row().account, name: 'Renamed' } };
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }

test('active and archived lists share immutable rows; totals use exact active-only currency buckets', () => {
  const input = [row('a', 100), row('b', -25), row('c', 200, 'USD'), row('d', 0, 'EUR'), row('e', 99, 'INR', 'archived')];
  const model = buildCashListModel(input);
  assert.deepEqual(model.active.map(x => x.account.id), ['a', 'b', 'c', 'd']);
  assert.deepEqual(model.archived.map(x => x.account.id), ['e']);
  assert.deepEqual(model.activeTotals, [{ currency: 'INR', minorUnits: 75 }, { currency: 'USD', minorUnits: 200 }, { currency: 'EUR', minorUnits: 0 }]);
  assert.ok(Object.isFrozen(model.active[0].account)); assert.ok(Object.isFrozen(model.activeTotals));
  (input[0].balance as {minorUnits: number}).minorUnits = 999;
  assert.equal(model.active[0].balance.minorUnits, 100);
});

test('invalid rows, duplicate IDs, wrong group/currency, overflow and unsafe amounts fail closed', () => {
  const valid = row();
  for (const rows of [null, [valid, valid], [{ ...valid, account: { ...valid.account, type: 'bank' } }],
    [{ ...valid, balance: { currency: 'USD', minorUnits: 0 } }], [row('a', 1.5)], [row('a', Number.MAX_SAFE_INTEGER), row('b', 1)], [{ ...valid, extra: true }]]) {
    assert.throws(() => buildCashListModel(rows));
  }
});

test('idle/loading/empty/ready/refreshing/error distinguish stale data and recover', async () => {
  let values: CashAccountRow[] = []; let failed = false;
  const c = createCashListController({ list: async () => { if (failed) throw Error('private detail'); return values; }, manage: async () => updated });
  const seen: string[] = []; c.subscribe(() => { seen.push(c.getSnapshot().read.status); });
  assert.equal(c.getSnapshot().read.status, 'idle');
  await c.refresh(); assert.equal(c.getSnapshot().read.status, 'empty'); assert.ok(seen.includes('loading'));
  values = [row('a', 0, 'INR', 'archived')]; await c.refresh(); assert.equal(c.getSnapshot().read.status, 'ready');
  assert.equal(c.getSnapshot().read.model?.active.length, 0); assert.ok(seen.includes('refreshing'));
  const last = c.getSnapshot(); failed = true; await assert.rejects(c.refresh(), /Cash list refresh failed/);
  assert.equal(c.getSnapshot().read.status, 'error'); assert.equal(c.getSnapshot().read.model, last.read.model); assert.equal(c.getSnapshot().revision, last.revision);
  assert.equal(await c.manage(rename, last.revision), false);
  failed = false; values = [row()]; await c.refresh(); assert.equal(c.getSnapshot().read.status, 'ready'); assert.ok(c.getSnapshot().revision > last.revision);
});

test('save refresh queues fresh read after an older in-flight snapshot; missing committed ID rejects', async () => {
  const older = deferred<CashAccountRow[]>(); let calls = 0;
  const c = createCashListController({ list: () => ++calls === 1 ? older.promise : Promise.resolve([row()]), manage: async () => updated });
  const first = c.refresh(); const after = c.refreshAfterSave('a');
  await Promise.resolve(); assert.equal(calls, 1); assert.equal(c.getSnapshot().busy, true);
  older.resolve([]); await first; await after; assert.equal(calls, 2); assert.equal(c.getSnapshot().read.model?.active[0].account.id, 'a');
  await assert.rejects(c.refreshAfterSave('missing'), /Cash list refresh failed/); assert.equal(c.getSnapshot().read.status, 'error');
  assert.equal(c.getSnapshot().read.model?.active[0].account.id, 'a');
});

test('manage requires current ready revision and active expected name; rapid duplicate blocked', async () => {
  const gate = deferred<CashLifecycleResult>(); let calls = 0; let values = [row()];
  const c = createCashListController({ list: async () => values, manage: () => { calls++; return gate.promise; } });
  await c.refresh(); const revision = c.getSnapshot().revision;
  assert.equal(await c.manage(rename, revision - 1), false);
  assert.equal(await c.manage({ ...rename, expectedName: 'Other' }, revision), false);
  const pending = c.manage(rename, revision); assert.equal(await c.manage(rename, revision), false); assert.equal(calls, 1);
  values = [{ ...row(), account: { ...row().account, name: 'Renamed' } }]; gate.resolve(updated); await pending;
  assert.deepEqual(c.getSnapshot().management, { status: 'settled', outcome: 'updated', refresh: 'success' });
  assert.equal(c.getSnapshot().read.model?.active[0].account.name, 'Renamed'); assert.equal(await c.manage(rename, revision), false);
});

test('committed management result survives refresh failure; refresh retry never mutates', async () => {
  let failing = false; let writes = 0; let values = [row()];
  const c = createCashListController({ list: async () => { if (failing) throw Error('read'); return values; },
    manage: async () => { writes++; failing = true; values = [{ ...row(), account: { ...row().account, name: 'Renamed' } }]; return updated; } });
  await c.refresh(); const revision = c.getSnapshot().revision;
  await c.manage(rename, revision); assert.deepEqual(c.getSnapshot().management, { status: 'settled', outcome: 'updated', refresh: 'failed' });
  assert.equal(c.getSnapshot().read.status, 'error'); assert.equal(await c.manage(rename, revision), false);
  failing = false; await c.refresh(); assert.equal(c.getSnapshot().read.model?.active[0].account.name, 'Renamed'); assert.equal(writes, 1);
});

test('uncertain or invalid management result is never replayed automatically; old callbacks expire', async () => {
  let calls = 0; const c = createCashListController({ list: async () => [row()], manage: async () => {
    if (++calls === 1) throw Error('uncertain'); return { ...updated, account: { ...row('other').account, name: 'Renamed' } };
  } });
  await c.refresh(); const first = c.getSnapshot().revision; await c.manage(rename, first);
  assert.deepEqual(c.getSnapshot().management, { status: 'settled', outcome: 'uncertain', refresh: 'success' });
  assert.equal(await c.manage(rename, first), false); assert.equal(calls, 1);
  await c.manage(rename, c.getSnapshot().revision); assert.equal(calls, 2);
  assert.deepEqual(c.getSnapshot().management, { status: 'settled', outcome: 'uncertain', refresh: 'success' });
});

function driver(): SqliteDriver {
  const db = new DatabaseSync(':memory:');
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
const create = (id: string, amount = '0'): CashCreateCommand => ({ kind: 'cash', name: 'Fixture', currency: 'INR', openingAmount: amount,
  effectiveDate: '2026-12-07', accountId: id, operationKey: 'create-' + id, opening: amount === '0' ? null : { eventId: 'event-' + id, entryId: 'entry-' + id, operationKey: 'open-' + id, recordedAt: '2026-12-07T12:00:00.000Z' } });

test('real SQLite save controller refreshes shared state; rename/archive reflect persisted ledger balances', async () => {
  const db = createSqliteDatabase(async () => driver()); const repo = createCashRepository(db); const list = createCashListController(repo);
  const context: CashFormContext = { group: 'cash', draft: { name: 'Fixture', currency: 'INR', openingAmount: '0' }, formRevision: 1, moneyRevision: 0, allowedCurrencies: ['INR'], interactionReady: true };
  const save = createCashSaveController({ readContext: () => context, prepareIdentity: () => create('a'), repository: repo, refreshAccounts: list.refreshAfterSave });
  try {
    await list.refresh(); await save.save(context); assert.equal(save.getSnapshot().status, 'saved');
    assert.equal(list.getSnapshot().read.model?.active[0].account.id, 'a');
    await list.manage(rename, list.getSnapshot().revision); assert.equal(list.getSnapshot().read.model?.active[0].account.name, 'Renamed');
    await list.manage({ ...archive, expectedName: 'Renamed' }, list.getSnapshot().revision);
    assert.equal(list.getSnapshot().read.model?.active.length, 0); assert.equal(list.getSnapshot().read.model?.archived[0].account.id, 'a');
    await repo.create(create('b', '12.50')); await list.refreshAfterSave('b');
    await list.manage({ ...archive, accountId: 'b' }, list.getSnapshot().revision);
    assert.deepEqual(list.getSnapshot().management, { status: 'settled', outcome: 'nonzero-balance', refresh: 'success' });
    assert.deepEqual(list.getSnapshot().read.model?.activeTotals, [{ currency: 'INR', minorUnits: 1250 }]);
  } finally { await db.close(); }
});
