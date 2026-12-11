import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { buildAccountDetail } from '../../src/features/accounts/account-detail-model';
import { formatAccountAmount } from '../../src/features/accounts/account-overview';
import { createSharedV8AccountRuntime, sharedV8FormContext, validateSharedV8Form, verifySharedV8Rows,
  type SharedV8FormContext } from '../../src/features/accounts/application/shared-v8-account-runtime';
import { verifySharedV7Rows } from '../../src/features/accounts/application/shared-v7-account-runtime';
import { createSyntheticWalletIdentityFactory } from '../../src/features/accounts/application/synthetic-shared-identity';
import type { SharedV8AccountRepository } from '../../src/features/accounts/application/shared-v6-account-repository';
import { createIsolatedSharedV8AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedWalletFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const clock = () => new Date('2026-12-09T08:00:00.000Z');
const fmt = (minorUnits: number, currency: 'INR' | 'USD' = 'INR') => formatAccountAmount({ currency, minorUnits }, prefs);
function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
function setup(group: 'cash' | 'bank' | 'credit-card' | 'wallet', amount = '25.67', currency: 'INR' | 'USD' = 'INR'): AccountSetupSession {
  let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group }, prefs);
  session = updateAccountSetup(session, { type: 'name', group, formRevision: session.formRevision, value: 'Synthetic ' + group }, prefs);
  if (currency !== 'INR') {
    session = updateAccountSetup(session, { type: 'currency', group, value: currency, currency: 'INR',
      formRevision: session.formRevision, moneyRevision: session.moneyRevisions[group] }, prefs);
    // Empty money drafts change currency immediately. Confirmation is only
    // required when replacing a unit that already has entered money.
    assert.equal(session.currencyChange, null);
    assert.equal(session.drafts[group]?.currency, currency);
  }
  const origin = { currency, formRevision: session.formRevision, moneyRevision: session.moneyRevisions[group] };
  if (group === 'credit-card') {
    session = updateAccountSetup(session, { type: 'card.money', field: 'creditLimit', value: '1000', ...origin }, prefs);
    session = updateAccountSetup(session, { type: 'card.money', field: 'outstandingAmount', value: amount, ...origin }, prefs);
  } else session = updateAccountSetup(session, { type: 'amount', group, value: amount, ...origin }, prefs);
  return session;
}
const form = (group: 'cash' | 'bank' | 'credit-card' | 'wallet' = 'wallet', amount = '25.67',
    currency: 'INR' | 'USD' = 'INR', revision = 1) => sharedV8FormContext(setup(group, amount, currency), ['INR', 'USD'], revision, true);
type Runtime = ReturnType<typeof createSharedV8AccountRuntime>;
function lease(runtime: Runtime, read: () => SharedV8FormContext) {
  const editor = runtime.attachEditor(read); assert.ok(editor); return editor;
}
async function save(runtime: Runtime, value: SharedV8FormContext) {
  const editor = lease(runtime, () => value);
  assert.equal(await editor.save(value), true);
  assert.equal(runtime.getSnapshot().editor?.status, 'saved');
  assert.equal(editor.release(), true);
}
const owner = (path: string) => createIsolatedSharedV8AccountOwner(async () => driver(path));
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-v8-runtime-'));
  try {
    const path = join(dir, 'synthetic.db');
    const migration = createGuardedWalletFixtureDatabase(async () => driver(path));
    try { await migration.initialize(); } finally { await migration.close(); }
    await work(path);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function counts(path: string) {
  const db = new DatabaseSync(path);
  try { return ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'wallet_create_evidence',
    'pending_account_create', 'pending_bank_lifecycle'].map(table => Number(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n)); }
  finally { db.close(); }
}

test('V8 Wallet draft saves positive and blank zero alongside three other groups; overview and detail reconcile after restart', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV8AccountRuntime(journal, clock);
  try {
    assert.equal(await runtime.initialize(), true);
    await save(runtime, form('cash', '100')); await save(runtime, form('bank', '-12.34'));
    await save(runtime, form('credit-card', '25.67')); await save(runtime, form());
    await save(runtime, form('wallet', '')); await save(runtime, form('wallet', '12.34', 'USD'));
    const view = runtime.getSnapshot(), rows = view.rows; assert.ok(rows);
    const wallets = rows.filter(row => row.account.type === 'wallet');
    assert.deepEqual(wallets.map(row => [row.balance.currency, row.balance.minorUnits]).sort(), [['INR', 0], ['INR', 2567], ['USD', 1234]]);
    const overview = runtime.getOverview(prefs); assert.ok(overview);
    const group = overview.groups.find(row => row.id === 'wallet'); assert.ok(group);
    assert.equal(group.rows.length, 3);
    assert.deepEqual(group.totals.map(row => [row.currency, row.amount]), [['INR', fmt(2567)], ['USD', fmt(1234, 'USD')]]);
    assert.equal(overview.summaries.find(row => row.currency === 'INR')?.assets, fmt(12567));
    assert.equal(overview.summaries.find(row => row.currency === 'INR')?.liabilities, fmt(3801));
    assert.equal(overview.summaries.find(row => row.currency === 'INR')?.netWorth, fmt(8766));
    assert.equal(overview.summaries.find(row => row.currency === 'USD')?.netWorth, fmt(1234, 'USD'));
    for (const row of wallets) {
      const history = await runtime.readHistory(row.account.id, view.revision); assert.ok(history);
      assert.deepEqual(history.paymentModes, []); assert.equal(history.cardTerms, undefined);
      const detail = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs), '2026-12');
      assert.equal(detail.balance, fmt(row.balance.minorUnits, row.balance.currency as 'INR' | 'USD'));
      assert.equal(detail.monthly.total, fmt(0, row.balance.currency as 'INR' | 'USD'));
      assert.equal(history.movements.length, row.balance.minorUnits ? 1 : 0);
      if (history.movements.length) assert.equal(detail.days[0].rows[0].label, 'Opening Balance');
    }
    assert.equal(runtime.close(), true); await journal.close();
    assert.deepEqual(counts(path), [6, 5, 5, 6, 3, 0, 0]);
    const restarted = createSharedV8AccountRuntime(journal, clock);
    assert.equal(await restarted.initialize(), true);
    assert.deepEqual(restarted.getOverview(prefs), overview); assert.deepEqual(restarted.getSnapshot().rows, rows);
    assert.equal(restarted.close(), true);
  } finally { await journal.close(); }
}));

test('Wallet editor rejects stale origin, incomplete or blocked draft and duplicate Save across groups', async () => fixture(async path => {
  const journal = owner(path); let stages = 0;
  const runtime = createSharedV8AccountRuntime({ ...journal, stage: async command => { stages++; return journal.stage(command); } }, clock);
  try {
    await runtime.initialize();
    for (const amount of ['0.', '-1', '1.001', '10000000']) assert.equal(validateSharedV8Form(form('wallet', amount)), null);
    const original = form(); let current = form('wallet', '25.67', 'INR', 2);
    const editor = lease(runtime, () => current);
    assert.equal(runtime.attachEditor(() => form('cash')), null);
    assert.equal(runtime.getOverview(prefs), null);
    await editor.save(original);
    assert.equal(runtime.getSnapshot().editor?.status, 'invalid'); assert.equal(stages, 0);
    current = original;
    const stop = runtime.subscribe(() => {
      if (runtime.getSnapshot().editor?.status === 'preparing') current = form('wallet', '25.67', 'INR', 3);
    });
    try { await editor.save(original); } finally { stop(); }
    assert.equal(stages, 0);
    current = original;
    assert.deepEqual(await Promise.all([editor.save(original), editor.save(original)]), [true, false]);
    assert.equal(stages, 1); assert.equal(editor.release(), true);
    assert.equal(runtime.close(), true); await journal.close(); assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
  } finally { await journal.close(); }
}));

test('Wallet result refresh mismatch retries only reads and verifies before acknowledgment', async () => fixture(async path => {
  const journal = owner(path); let mismatch = false, stages = 0, commits = 0, acks = 0;
  const port: SharedV8AccountRepository = { ...journal,
    stage: async command => { stages++; return journal.stage(command); },
    commit: async command => { commits++; return journal.commit(command); },
    acknowledge: async command => { acks++; return journal.acknowledge(command); },
    list: async () => (await journal.list()).map(row => mismatch && row.account.type === 'wallet' ?
      { ...row, balance: { ...row.balance, minorUnits: row.balance.minorUnits + 1 } } : row),
  };
  const runtime = createSharedV8AccountRuntime(port, clock);
  try {
    await runtime.initialize(); const value = form(), editor = lease(runtime, () => value);
    mismatch = true; await editor.save(value);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved-refresh-failed');
    assert.equal(runtime.getOverview(prefs), null); assert.equal(acks, 0);
    assert.equal((await journal.inspect()).create.status, 'committed');
    assert.equal(await editor.save(value), false);
    mismatch = false; assert.equal(await editor.retryRefresh(), true);
    assert.deepEqual([stages, commits, acks], [1, 1, 1]); assert.equal(editor.release(), true);
    assert.ok(runtime.getOverview(prefs)); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

for (const phase of ['prepared', 'committed'] as const) {
  test('Wallet restart recovery requires explicit ' + phase + ' resolution before admitting another group', async () => fixture(async path => {
    const journal = owner(path), runtime = createSharedV8AccountRuntime({ ...journal, commit: async command => {
      if (phase === 'committed') await journal.commit(command);
      throw new Error('Synthetic interruption');
    } }, clock);
    try {
      await runtime.initialize(); const value = form(), editor = lease(runtime, () => value);
      await editor.save(value);
      assert.equal(runtime.getSnapshot().editor?.status, 'recovery-required');
      assert.equal(editor.detach(), true); assert.equal(runtime.close(), true); await journal.close();
      const before = counts(path), restarted = createSharedV8AccountRuntime(journal, clock);
      await restarted.initialize();
      const pending = restarted.getSnapshot().recovery; assert.ok(pending); assert.equal(pending.status, phase);
      assert.equal(restarted.getOverview(prefs), null); assert.equal(restarted.attachEditor(() => form('bank')), null);
      assert.equal(await restarted.recover('acknowledge', { ...pending }), false);
      assert.deepEqual(counts(path), before);
      if (pending.status === 'prepared') assert.equal(await restarted.recover('resume', pending), true);
      const committed = restarted.getSnapshot().recovery; assert.ok(committed); assert.equal(committed.status, 'committed');
      assert.equal(committed.command.kind, 'wallet');
      assert.equal(await restarted.readHistory(committed.accountId, restarted.getSnapshot().revision), null);
      assert.equal(await restarted.recover('acknowledge', committed), true);
      assert.ok(await restarted.readHistory(committed.accountId, restarted.getSnapshot().revision));
      assert.equal(restarted.close(), true); await journal.close(); assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    } finally { await journal.close(); }
  }));
}

test('Exact acknowledged Wallet replay is verified, never committed or acknowledged a second time', async () => fixture(async path => {
  const journal = owner(path);
  try {
    const value = form(), parsed = validateSharedV8Form(value);
    assert.ok(parsed); assert.equal(parsed.kind, 'wallet');
    const command = createSyntheticWalletIdentityFactory(clock)(parsed);
    await journal.stage(command); await journal.commit(command); await journal.acknowledge(command);
    let commits = 0, acks = 0;
    const runtime = createSharedV8AccountRuntime({ ...journal,
      commit: async input => { commits++; return journal.commit(input); },
      acknowledge: async input => { acks++; return journal.acknowledge(input); },
    }, clock);
    await runtime.initialize(); await save(runtime, value);
    assert.deepEqual([commits, acks], [0, 0]); assert.equal(runtime.getSnapshot().rows?.length, 1);
    assert.equal(runtime.close(), true); await journal.close(); assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
  } finally { await journal.close(); }
}));

test('V8 list admission rejects negative Wallet, duplicate cross-group identity and unrelated metadata without widening V7', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV8AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); await save(runtime, form()); await save(runtime, form('cash', '1'));
    const rows = runtime.getSnapshot().rows; assert.ok(rows);
    const wallet = rows.find(row => row.account.type === 'wallet'), cash = rows.find(row => row.account.type === 'cash');
    assert.ok(wallet && cash); assert.throws(() => verifySharedV7Rows(rows));
    assert.equal(verifySharedV8Rows(rows), rows);
    for (const invalid of [
      { ...wallet, balance: { ...wallet.balance, minorUnits: -1 } },
      { ...wallet, bankRevision: 0 }, { ...wallet, account: { ...wallet.account, status: 'archived' as const } },
      { ...wallet, paymentModes: [{ id: 'wrong', name: 'Wrong', kind: 'upi' as const }] },
      { ...wallet, cardDebt: { outstanding: wallet.balance, balancePayable: null } },
    ]) assert.throws(() => verifySharedV8Rows([invalid, cash]));
    assert.throws(() => verifySharedV8Rows([wallet, { ...cash, account: { ...cash.account, id: wallet.account.id } }]));
    const broken = createSharedV8AccountRuntime({ ...journal, list: async () => [{ ...wallet, bankRevision: 0 }] }, clock);
    assert.equal(runtime.close(), true);
    assert.equal(await broken.initialize(), false); assert.equal(broken.getOverview(prefs), null);
    assert.equal(broken.close(), true);
  } finally { await journal.close(); }
}));

test('Wallet history blocks active editor and discards stale read after list refresh', async () => fixture(async path => {
  const journal = owner(path); let pause = false, release = () => {}, entered = () => {};
  const reading = new Promise<void>(resolve => { entered = resolve; });
  const runtime = createSharedV8AccountRuntime({ ...journal, readHistory: async id => {
    const history = await journal.readHistory(id);
    if (pause) await new Promise<void>(resolve => { release = resolve; entered(); });
    return history;
  } }, clock);
  try {
    await runtime.initialize(); await save(runtime, form());
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    assert.equal(await runtime.readHistory(row.account.id, view.revision - 1), null);
    const editor = lease(runtime, () => form());
    assert.equal(await runtime.readHistory(row.account.id, view.revision), null); assert.equal(editor.release(), true);
    pause = true; const pending = runtime.readHistory(row.account.id, view.revision);
    await reading; await runtime.refresh(); release(); assert.equal(await pending, null);
    assert.equal(runtime.close(), true);
  } finally { release(); await journal.close(); }
}));

test('Wallet runtime refuses fabricated later movements in otherwise balanced detail', async () => fixture(async path => {
  const journal = owner(path);
  const runtime = createSharedV8AccountRuntime({ ...journal, readHistory: async id => {
    const history = await journal.readHistory(id);
    return history && { ...history, movements: history.movements.map(row => ({ ...row, kind: 'income' as const })) };
  } }, clock);
  try {
    await runtime.initialize(); await save(runtime, form());
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    await assert.rejects(runtime.readHistory(row.account.id, view.revision));
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));
