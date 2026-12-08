import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateResult } from '../../src/features/accounts/application/cash-repository';
import { validateCashForm, type CashFormContext, type CashFormValue } from '../../src/features/accounts/groups/cash/cash-form';
import { createCashSaveController, type CashIdentity } from '../../src/features/accounts/groups/cash/cash-save-controller';

const context = (changes: Partial<CashFormContext> = {}): CashFormContext => ({ group: 'cash', draft: { name: ' Fixture ', currency: 'INR', openingAmount: '12.50' },
  formRevision: 1, moneyRevision: 0, allowedCurrencies: ['INR', 'USD'], interactionReady: true, ...changes });
const identity = (value: CashFormValue): CashIdentity => ({ accountId: 'cash-id', operationKey: 'create-key', effectiveDate: '2026-12-07',
  opening: value.minorUnits === 0 ? null : { eventId: 'event-id', entryId: 'entry-id', operationKey: 'opening-key', recordedAt: '2026-12-07T12:00:00.000Z' } });
const created = Object.freeze({ status: 'created' as const, accountId: 'cash-id' });
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}
function fixture(create: (command: CashCreateCommand) => Promise<CashCreateResult> = async () => created,
    refresh: (id: string) => Promise<void> = async () => {}, prepare = identity) {
  let live = context();
  let identities = 0;
  const calls: CashCreateCommand[] = [];
  const refreshes: string[] = [];
  const controller = createCashSaveController({ readContext: () => live,
    prepareIdentity(value) { identities++; return prepare(value); },
    repository: { create: command => { calls.push(command); return create(command); } },
    refreshAccounts: id => { refreshes.push(id); return refresh(id); } });
  return { controller, calls, refreshes, identities: () => identities, live: () => live, update: (value: CashFormContext) => { live = value; } };
}

test('Cash draft validation is exact and limited to configured currencies; blank defaults to zero', () => {
  const valid = validateCashForm(context());
  assert.ok(valid.ok); assert.equal(valid.value.name, 'Fixture'); assert.equal(valid.value.minorUnits, 1250);
  const draft = context().draft!;
  const invalid: Array<[CashFormContext, string]> = [
    [context({ group: 'bank' }), 'inactive'], [context({ draft: null }), 'inactive'],
    [context({ interactionReady: false }), 'unavailable'], [context({ moneyRevision: -1 }), 'origin'],
    [context({ formRevision: NaN }), 'origin'], [context({ allowedCurrencies: ['USD'] }), 'currency'],
    [context({ draft: { ...draft, currency: 'JPY' }, allowedCurrencies: ['JPY'] }), 'currency'],
    [context({ draft: { ...draft, name: ' ' } }), 'name'],
    ...[' ', '.', '0.', '-1', '0.001', '1e2', '90071992547409.92'].map(amount => [context({ draft: { ...draft, openingAmount: amount } }), 'opening-amount'] as [CashFormContext, string]),
  ];
  for (const [input, error] of invalid) assert.deepEqual(validateCashForm(input), { ok: false, error });
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    for (const openingAmount of ['', '0', '0.00']) {
      const zero = validateCashForm(context({ draft: { ...draft, currency, openingAmount }, allowedCurrencies: [currency] }));
      assert.ok(zero.ok); assert.equal(zero.value.minorUnits, 0);
      assert.equal(zero.value.origin.openingAmount, openingAmount);
      assert.equal(zero.value.commandOpeningAmount, openingAmount === '' ? '0' : openingAmount);
    }
  }
});

test('invalid or stale snapshots never prepare identities or write', async () => {
  const f = fixture(); const original = f.live(); const draft = original.draft!;
  const changes = [context({ group: 'wallet' }), context({ formRevision: 2 }), context({ moneyRevision: 1 }),
    context({ draft: { ...draft, name: 'New' } }), context({ draft: { ...draft, openingAmount: '2' } }),
    context({ draft: { ...draft, currency: 'USD' } }), context({ allowedCurrencies: ['USD'] }), context({ interactionReady: false })];
  for (const live of changes) { f.update(live); assert.equal(await f.controller.save(original), true); assert.deepEqual(f.controller.getSnapshot(), { status: 'invalid', error: 'stale' }); }
  f.update(original);
  await f.controller.save(context({ draft: { ...draft, openingAmount: '.' } }));
  assert.deepEqual(f.controller.getSnapshot(), { status: 'invalid', error: 'opening-amount' });
  assert.equal(f.identities(), 0); assert.equal(f.calls.length, 0);
  await f.controller.save(original); assert.equal(f.calls.length, 1);
});

test('one flight through commit and refresh; observer errors cannot corrupt outcome', async () => {
  const write = deferred<CashCreateResult>(); const refresh = deferred<void>();
  const f = fixture(() => write.promise, () => refresh.promise); const states: string[] = [];
  f.controller.subscribe(() => { throw Error('observer'); });
  const unsubscribe = f.controller.subscribe(() => { states.push(f.controller.getSnapshot().status); });
  const pending = f.controller.save(f.live());
  assert.equal(f.controller.getSnapshot().status, 'saving');
  assert.equal(await f.controller.save(f.live()), false); assert.equal(await f.controller.retrySave(), false);
  assert.equal(f.calls.length, 1); assert.equal(f.refreshes.length, 0);
  write.resolve(created); await Promise.resolve();
  assert.equal(f.controller.getSnapshot().status, 'refreshing'); assert.deepEqual(f.refreshes, ['cash-id']);
  assert.equal(await f.controller.save(f.live()), false); assert.equal(await f.controller.retryRefresh(), false);
  refresh.resolve(); await pending; unsubscribe();
  assert.deepEqual(f.controller.getSnapshot(), { status: 'saved', commit: { accountId: 'cash-id', result: 'created' } });
  assert.deepEqual(states, ['preparing', 'saving', 'refreshing', 'saved']);
  assert.equal(await f.controller.save(f.live()), false); assert.equal(f.identities(), 1);
});

test('uncertain result retains frozen original command and blocks changed context', async () => {
  let attempts = 0; const prepared = identity(validateValue(context()));
  const f = fixture(async () => { if (++attempts === 1) throw Error('private fixture detail'); return { status: 'replayed', accountId: 'original-id' }; }, async () => {}, () => prepared);
  const original = f.live(); await f.controller.save(original);
  assert.deepEqual(f.controller.getSnapshot(), { status: 'retry-required' });
  assert.ok(Object.isFrozen(f.calls[0])); assert.ok(Object.isFrozen(f.calls[0].opening));
  (prepared.opening as { eventId: string }).eventId = 'changed-id';
  assert.equal(await f.controller.save(original), false);
  f.update(context({ group: 'bank' })); await f.controller.retrySave();
  assert.equal(f.controller.getSnapshot().status, 'retry-blocked'); assert.equal(f.calls.length, 1);
  f.update(original); await f.controller.retrySave();
  assert.equal(f.calls[0], f.calls[1]); assert.equal(f.calls[1].opening?.eventId, 'event-id'); assert.equal(f.identities(), 1);
  assert.deepEqual(f.controller.getSnapshot(), { status: 'saved', commit: { accountId: 'original-id', result: 'replayed' } });
  assert.deepEqual(f.refreshes, ['original-id']);
});
function validateValue(value: CashFormContext): CashFormValue {
  const result = validateCashForm(value); if (!result.ok) throw Error('fixture invalid'); return result.value;
}

test('refresh failure retains committed outcome; retry refresh does not call create', async () => {
  let tries = 0; const f = fixture(async () => created, async () => { if (++tries === 1) throw Error('refresh failed'); });
  await f.controller.save(f.live());
  assert.deepEqual(f.controller.getSnapshot(), { status: 'saved-refresh-failed', commit: { accountId: 'cash-id', result: 'created' } });
  assert.equal(await f.controller.save(f.live()), false); assert.equal(await f.controller.retrySave(), false);
  // A committed result can refresh even if the original editor is no longer active.
  f.update(context({ group: null, draft: null })); await f.controller.retryRefresh();
  assert.equal(f.controller.getSnapshot().status, 'saved'); assert.equal(f.calls.length, 1); assert.equal(f.identities(), 1);
  assert.deepEqual(f.refreshes, ['cash-id', 'cash-id']);
});

test('conflicting key is terminal for this editor, with no refresh or re-key', async () => {
  const f = fixture(async () => ({ status: 'conflict' })); await f.controller.save(f.live());
  assert.deepEqual(f.controller.getSnapshot(), { status: 'conflict' });
  assert.equal(await f.controller.retrySave(), false); assert.equal(await f.controller.save(f.live()), false);
  assert.equal(f.calls.length, 1); assert.equal(f.refreshes.length, 0);
});

test('identity preparation error or stale context during preparation cannot write', async () => {
  let calls = 0; const f = fixture(async () => created, async () => {}, value => {
    if (++calls === 1) return { ...identity(value), effectiveDate: 'invalid' };
    return identity(value);
  });
  await f.controller.save(f.live()); assert.equal(f.controller.getSnapshot().status, 'preparation-failed'); assert.equal(f.calls.length, 0);
  const original = f.live(); const stop = f.controller.subscribe(() => { if (f.controller.getSnapshot().status === 'saving') f.update(context({ formRevision: 99 })); });
  await f.controller.save(original); stop(); assert.deepEqual(f.controller.getSnapshot(), { status: 'invalid', error: 'stale' }); assert.equal(f.calls.length, 0);
  f.update(original); await f.controller.save(original); assert.equal(f.controller.getSnapshot().status, 'saved'); assert.equal(f.calls.length, 1);
});

test('invalid committed identity is treated as uncertain, not as safe new save', async () => {
  const f = fixture(async () => ({ status: 'created', accountId: 'wrong-id' })); await f.controller.save(f.live());
  assert.equal(f.controller.getSnapshot().status, 'retry-required'); assert.equal(await f.controller.save(f.live()), false); assert.equal(f.refreshes.length, 0);
});

test('blank and explicit zero submit valid decimal amounts with null opening metadata', async () => {
  for (const openingAmount of ['', '0', '0.00']) {
    const f = fixture(); f.update(context({ draft: { ...context().draft!, openingAmount } }));
    await f.controller.save(f.live());
    assert.equal(f.controller.getSnapshot().status, 'saved');
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].opening, null);
    assert.equal(f.calls[0].openingAmount, openingAmount === '' ? '0' : openingAmount);
    assert.equal(await f.controller.save(f.live()), false);
  }
});

test('blank and explicit zero retain distinct raw origins and retry only the original command', async () => {
  let attempts = 0;
  const f = fixture(async () => { if (++attempts === 1) throw Error('response lost'); return { status: 'replayed', accountId: 'cash-id' }; });
  const blank = context({ draft: { ...context().draft!, openingAmount: '' } });
  const zero = context({ draft: { ...context().draft!, openingAmount: '0' } });
  f.update(zero);
  await f.controller.save(blank);
  assert.deepEqual(f.controller.getSnapshot(), { status: 'invalid', error: 'stale' });
  assert.equal(f.calls.length, 0); assert.equal(f.identities(), 0);
  f.update(blank); await f.controller.save(blank);
  assert.equal(f.controller.getSnapshot().status, 'retry-required');
  assert.equal(f.calls[0].openingAmount, '0'); assert.equal(f.calls[0].opening, null);
  f.update(zero); await f.controller.retrySave();
  assert.equal(f.controller.getSnapshot().status, 'retry-blocked'); assert.equal(f.calls.length, 1);
  f.update(blank); await f.controller.retrySave();
  assert.equal(f.calls[0], f.calls[1]); assert.equal(f.identities(), 1);
  assert.equal(f.controller.getSnapshot().status, 'saved');
});

function sqliteFixture(): SqliteDriver {
  const db = new DatabaseSync(':memory:');
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
test('real SQLite lost response, same-command replay and committed list refresh', async () => {
  const db = createSqliteDatabase(async () => sqliteFixture()); const repo = createCashRepository(db); let responseLost = true;
  const f = fixture(async command => { const result = await repo.create(command); if (responseLost) { responseLost = false; throw Error('response lost'); } return result; },
    async id => { const rows = await repo.list(); assert.equal(rows.length, 1); assert.equal(rows[0].account.id, id); assert.equal(rows[0].balance.minorUnits, 1250); });
  try {
    await f.controller.save(f.live()); assert.equal(f.controller.getSnapshot().status, 'retry-required'); assert.equal(f.refreshes.length, 0);
    await f.controller.retrySave(); assert.deepEqual(f.controller.getSnapshot(), { status: 'saved', commit: { accountId: 'cash-id', result: 'replayed' } });
    assert.equal(f.calls[0], f.calls[1]); assert.equal(f.identities(), 1);
    const counts = await db.read(async s => Promise.all(['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations'].map(async table => (await s.first<{n: number}>('SELECT count(*) AS n FROM ' + table, []))?.n)));
    assert.deepEqual(counts, [1, 1, 1, 1]);
  } finally { await db.close(); }
});

test('Cash Save cannot admit an overlength name even when bypassing the native input', async () => {
  const f = fixture();
  const max = 'n'.repeat(30);
  const draft = context().draft!;
  const invalid = context({ draft: { ...draft, name: max + 'x' } });
  f.update(invalid);
  assert.deepEqual(validateCashForm(invalid), { ok: false, error: 'name' });
  await f.controller.save(invalid);
  assert.equal(f.calls.length, 0);
  assert.equal(f.identities(), 0);
  const valid = validateCashForm(context({ draft: { ...draft, name: max } }));
  assert.ok(valid.ok);
  assert.equal(valid.value.name, max);
});

test('Cash form and Save reject over-limit raw opening and preserve blank zero', async () => {
  const f = fixture();
  const draft = context().draft!;
  for (const openingAmount of ['10000000.00', '00000000', '9999999.999']) {
    const invalid = context({ draft: { ...draft, openingAmount } });
    f.update(invalid);
    assert.deepEqual(validateCashForm(invalid), { ok: false, error: 'opening-amount' });
    await f.controller.save(invalid);
    assert.equal(f.calls.length, 0);
    assert.equal(f.identities(), 0);
  }
  const accepted = validateCashForm(context({ draft: { ...draft, openingAmount: '9999999.99' } }));
  assert.ok(accepted.ok);
  assert.equal(accepted.value.minorUnits, 999999999);
});
