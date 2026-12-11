import assert from 'node:assert/strict';
import { createLoanConfirmationInteraction } from '../../src/features/accounts/application/loan-confirmation-interaction';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { investmentFormContext, validateInvestmentForm } from '../../src/features/accounts/application/investment-form';
import { projectLoanReadTerms } from '../../src/domain/accounts/loan/read-terms';
import { buildAccountDetail } from '../../src/features/accounts/account-detail-model';
import { buildLoanMonthlyCards, previewLoanMonthlyCards } from '../../src/features/accounts/loan-monthly-presentation';
import { formatAccountAmount } from '../../src/features/accounts/account-overview';
import { createSharedV9AccountRuntime, sharedV9FormContext, verifySharedV9Rows,
  type SharedV9FormContext } from '../../src/features/accounts/application/shared-v9-account-runtime';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { captureBasicLoanCreateSnapshot } from '../../src/domain/accounts/loan/create-codec';
import { verifySharedV8Rows } from '../../src/features/accounts/application/shared-v8-account-runtime';
import type { SharedV9AccountRepository } from '../../src/features/accounts/application/shared-v6-account-repository';
import { createIsolatedSharedV9AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedLoanFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const clock = () => new Date(2026, 11, 9, 12);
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
    currency: 'INR' | 'USD' = 'INR', revision = 1) => sharedV9FormContext(setup(group, amount, currency), ['INR', 'USD'], revision, true);
type Runtime = ReturnType<typeof createSharedV9AccountRuntime>;
function lease(runtime: Runtime, read: () => SharedV9FormContext) {
  const editor = runtime.attachEditor(read); assert.ok(editor); return editor;
}
async function save(runtime: Runtime, value: SharedV9FormContext) {
  const editor = lease(runtime, () => value);
  assert.equal(await editor.save(value), true);
  assert.equal(runtime.getSnapshot().editor?.status, 'saved');
  assert.equal(editor.release(), true);
}
const owner = (path: string) => createIsolatedSharedV9AccountOwner(async () => driver(path));
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-v9-runtime-'));
  try {
    const path = join(dir, 'synthetic.db');
    const migration = createGuardedLoanFixtureDatabase(async () => driver(path));
    try { await migration.initialize(); } finally { await migration.close(); }
    await work(path);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function counts(path: string) {
  const db = new DatabaseSync(path);
  try { return ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'loan_create_evidence',
    'pending_account_create', 'pending_bank_lifecycle'].map(table => Number(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n)); }
  finally { db.close(); }
}

const model = BASIC_LOAN_CALCULATION_MODEL;
function loanSession(currency: 'INR' | 'USD' = 'INR', startDate = '2025-12-09', annualRate = '12') {
  let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'loan', today: startDate }, prefs);
  session = updateAccountSetup(session, { type: 'name', group: 'loan', formRevision: session.formRevision, value: 'Synthetic Loan' }, prefs);
  if (currency !== 'INR') session = updateAccountSetup(session, { type: 'currency', group: 'loan', value: currency,
    currency: 'INR', formRevision: session.formRevision, moneyRevision: session.moneyRevisions.loan }, prefs);
  const moneyOrigin = { currency, formRevision: session.formRevision, moneyRevision: session.moneyRevisions.loan };
  session = updateAccountSetup(session, { type: 'loan.money', field: 'principal', value: '100000', ...moneyOrigin }, prefs);
  session = updateAccountSetup(session, { type: 'loan.money', field: 'emiAmount', value: '5000', ...moneyOrigin }, prefs);
  session = updateAccountSetup(session, { type: 'loan.details.toggle' }, prefs);
  session = updateAccountSetup(session, { type: 'loan.rate', value: annualRate }, prefs);
  // Expanding More Details rotates the form revision. An old native callback
  // must remain rejected; the actual new controls supply the fresh revision.
  const stale = updateAccountSetup(session, { type: 'loan.money', field: 'fees', value: '1000', ...moneyOrigin }, prefs);
  assert.equal(stale, session);
  const detailsOrigin = { currency, formRevision: session.formRevision, moneyRevision: session.moneyRevisions.loan };
  session = updateAccountSetup(session, { type: 'loan.money', field: 'fees', value: '1000', ...detailsOrigin }, prefs);
  session = updateAccountSetup(session, { type: 'loan.money', field: 'otherCharges', value: '500', ...detailsOrigin }, prefs);
  session = updateAccountSetup(session, { type: 'loan.details.toggle' }, prefs);
  assert.equal(session.drafts.loan?.fees, '1000');
  assert.equal(session.drafts.loan?.otherCharges, '500');
  session = updateAccountSetup(session, { type: 'calendar.open', group: 'loan' }, prefs);
  const picker = session.calendarDatePicker; assert.ok(picker);
  session = updateAccountSetup(session, { type: 'calendar.navigate', key: picker.key, revision: picker.revision,
    intent: { type: 'step', part: 'month', step: 1 } }, prefs);
  const moved = session.calendarDatePicker; assert.ok(moved);
  const dueDate = String(moved.year).padStart(4, '0') + '-' + String(moved.month).padStart(2, '0') + '-09';
  session = updateAccountSetup(session, { type: 'calendar.select', key: moved.key, revision: moved.revision, value: dueDate }, prefs);
  assert.equal(session.drafts.loan?.firstEmiDate, dueDate);
  return session;
}
function loanForm(session = loanSession(), revision = 1, ready = true): SharedV9FormContext {
  return sharedV9FormContext(session, ['INR', 'USD'], revision, ready);
}
function review(editor: ReturnType<typeof lease>, value: SharedV9FormContext) {
  const result = editor.reviewLoan(value, model);
  assert.equal(result?.status, 'confirmation-required');
  return result;
}
async function saveLoan(runtime: Runtime, value = loanForm()) {
  const editor = lease(runtime, () => value), preview = review(editor, value);
  assert.equal(await editor.confirmLoan(preview, true), true);
  assert.equal(runtime.getSnapshot().editor?.status, 'saved');
  assert.equal(editor.release(), true);
}

test('V9 mixed five-group runtime uses one lease, separate currency liabilities and opening-only Loan history', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, clock);
  try {
    assert.equal(await runtime.initialize(), true);
    await save(runtime, form('cash', '100')); await save(runtime, form('bank', '-12.34'));
    await save(runtime, form('credit-card', '25.67')); await save(runtime, form('wallet'));
    await saveLoan(runtime); await saveLoan(runtime, loanForm(loanSession('USD')));
    const view = runtime.getSnapshot(), rows = view.rows; assert.ok(rows);
    const loans = rows.filter(row => row.account.type === 'loan');
    assert.equal(loans.length, 2);
    assert.deepEqual(loans.map(row => [row.balance.currency, row.balance.minorUnits]).sort(), [['INR', -4926999], ['USD', -4926999]]);
    const overview = runtime.getOverview(prefs); assert.ok(overview);
    assert.equal(overview.summaries.find(row => row.currency === 'INR')?.assets, fmt(12567));
    assert.equal(overview.summaries.find(row => row.currency === 'INR')?.liabilities, fmt(4930800));
    assert.equal(overview.summaries.find(row => row.currency === 'INR')?.netWorth, fmt(-4918233));
    assert.equal(overview.summaries.find(row => row.currency === 'USD')?.liabilities, fmt(4926999, 'USD'));
    for (const row of loans) {
      const history = await runtime.readHistory(row.account.id, view.revision); assert.ok(history);
      assert.equal(history.movements.length, 1);
      assert.equal(history.movements[0].kind, 'opening');
      assert.deepEqual(history.movements[0].money, row.balance);
      assert.equal(history.cardTerms, undefined); assert.deepEqual(history.paymentModes, []);
      const detail = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs), '2026-12');
      assert.equal(detail.monthly.total, fmt(0, row.balance.currency as 'INR' | 'USD'));
    }
    assert.throws(() => verifySharedV8Rows(rows));
    assert.equal(runtime.close(), true); await journal.close();
    assert.deepEqual(counts(path), [6, 6, 6, 6, 2, 0, 0]);
    const restarted = createSharedV9AccountRuntime(journal, clock);
    assert.equal(await restarted.initialize(), true);
    assert.deepEqual(restarted.getSnapshot().rows, rows);
    assert.deepEqual(restarted.getOverview(prefs), overview);
    assert.equal(restarted.close(), true);
  } finally { await journal.close(); }
}));

test('Loan ordinary Save, fabricated review, decline, superseded review and stale raw origin cannot stage', async () => fixture(async path => {
  const journal = owner(path); let stages = 0;
  const runtime = createSharedV9AccountRuntime({ ...journal, stage: async command => { stages++; return journal.stage(command); } }, clock);
  try {
    await runtime.initialize();
    const original = loanForm(); let current = original;
    const editor = lease(runtime, () => current);
    assert.equal(runtime.attachEditor(() => form('cash')), null);
    assert.equal(await editor.save(original), false);
    const first = review(editor, original), second = review(editor, original);
    assert.equal(await editor.confirmLoan(first, true), false);
    assert.equal(await editor.confirmLoan({ ...second }, true), false);
    assert.equal(await editor.confirmLoan(second, false), false);
    assert.equal(await editor.confirmLoan(second, true), false);
    const stale = review(editor, original);
    current = loanForm(loanSession(), 2);
    assert.equal(await editor.confirmLoan(stale, true), false);
    assert.equal(editor.reviewLoan(original, model), null);
    current = loanForm(loanSession(), 3, false);
    assert.equal(editor.reviewLoan(current, model), null);
    assert.equal(stages, 0);
    current = original;
    const fresh = review(editor, original);
    assert.deepEqual(await Promise.all([editor.confirmLoan(fresh, true), editor.confirmLoan(fresh, true)]), [true, false]);
    assert.equal(stages, 1);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan confirmation is bound to the same lease and an unchanged local date', async () => fixture(async path => {
  const journal = owner(path); let now = clock(), stages = 0;
  const runtime = createSharedV9AccountRuntime({ ...journal, stage: async command => { stages++; return journal.stage(command); } }, () => new Date(now));
  try {
    await runtime.initialize(); const value = loanForm(), first = lease(runtime, () => value);
    const old = review(first, value);
    assert.equal(first.detach(), true);
    const second = lease(runtime, () => value);
    const prior = review(second, value);
    assert.equal(await second.confirmLoan(old, true), false);
    now = new Date(2026, 11, 10, 12);
    assert.equal(await second.confirmLoan(prior, true), false);
    const sameDay = review(second, value);
    const stop = runtime.subscribe(() => {
      if (runtime.getSnapshot().editor?.status === 'preparing') now = new Date(2026, 11, 11, 12);
    });
    try { await second.confirmLoan(sameDay, true); } finally { stop(); }
    assert.equal(stages, 0);
    assert.equal(runtime.getSnapshot().editor?.status, 'invalid');
    assert.equal(second.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Explicit model selection and complete supported terms are required, including before origination', async () => fixture(async path => {
  const journal = owner(path); let stages = 0;
  const runtime = createSharedV9AccountRuntime({ ...journal, stage: async command => { stages++; return journal.stage(command); } }, clock);
  try {
    await runtime.initialize(); let value = loanForm(), editor = lease(runtime, () => value);
    assert.deepEqual(editor.reviewLoan(value, 'flat'), { status: 'unavailable', reason: 'unsupported-model' });
    value = loanForm(loanSession('INR', '2027-01-09'));
    assert.deepEqual(editor.reviewLoan(value, model), { status: 'unavailable', reason: 'before-start' });
    value = loanForm(loanSession('INR', '2025-12-09', ''));
    assert.deepEqual(editor.reviewLoan(value, model), { status: 'unavailable', reason: 'missing-terms' });
    assert.equal(await editor.save(value), false);
    assert.equal(stages, 0); assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Verified committed Loan result mismatch retries only refresh, never a second stage or commit', async () => fixture(async path => {
  const journal = owner(path); let stages = 0, commits = 0, acks = 0, mismatch = false;
  const port: SharedV9AccountRepository = { ...journal,
    stage: async command => { stages++; return journal.stage(command); },
    commit: async command => { commits++; return journal.commit(command); },
    acknowledge: async command => { acks++; return journal.acknowledge(command); },
    list: async () => (await journal.list()).map(row => mismatch && row.account.type === 'loan'
      ? { ...row, balance: { ...row.balance, minorUnits: row.balance.minorUnits + 1 } } : row),
  };
  const runtime = createSharedV9AccountRuntime(port, clock);
  try {
    await runtime.initialize(); const value = loanForm(), editor = lease(runtime, () => value), preview = review(editor, value);
    mismatch = true;
    await editor.confirmLoan(preview, true);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved-refresh-failed');
    assert.equal(runtime.getOverview(prefs), null); assert.equal(acks, 0);
    assert.equal((await journal.inspect()).create.status, 'committed');
    assert.equal(await editor.confirmLoan(preview, true), false);
    mismatch = false;
    assert.equal(await editor.retryRefresh(), true);
    assert.deepEqual([stages, commits, acks], [1, 1, 1]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Lost Loan stage response reopens with exact prepared recovery and no regenerated identity or auto-write', async () => fixture(async path => {
  const journal = owner(path);
  const runtime = createSharedV9AccountRuntime({ ...journal, stage: async command => { await journal.stage(command); throw Error('Lost response'); } }, clock);
  try {
    await runtime.initialize(); const value = loanForm(), editor = lease(runtime, () => value), preview = review(editor, value);
    await editor.confirmLoan(preview, true);
    assert.equal(runtime.getSnapshot().editor?.status, 'recovery-required');
    const observed = (await journal.inspect()).create; assert.equal(observed.status, 'prepared');
    assert.equal(editor.detach(), true); assert.equal(runtime.close(), true); await journal.close();
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 1, 0]);
    const restarted = createSharedV9AccountRuntime(journal, () => new Date(2026, 11, 10, 12));
    assert.equal(await restarted.initialize(), true);
    const pending = restarted.getSnapshot().recovery; assert.ok(pending); assert.equal(pending.status, 'prepared');
    assert.deepEqual(pending, observed);
    assert.equal(restarted.attachEditor(() => value), null);
    assert.equal(await restarted.recover('resume', pending), true);
    const committed = restarted.getSnapshot().recovery; assert.ok(committed); assert.equal(committed.status, 'committed');
    assert.equal(committed.command.kind, 'loan');
    assert.deepEqual(captureBasicLoanCreateSnapshot(committed.command).plan.baseline.openingAmount, { currency: 'INR', minorUnits: -4926999 });
    assert.equal(await restarted.recover('acknowledge', committed), true);
    assert.equal(restarted.getSnapshot().rows?.length, 1);
    assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    assert.equal(restarted.close(), true);
  } finally { await journal.close(); }
}));

test('Confirmed fully repaid Basic Loan has zero balance and no ledger movement after save and restart', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, () => new Date(2027, 10, 9, 12));
  try {
    await runtime.initialize(); await saveLoan(runtime);
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    assert.equal(row.balance.minorUnits, 0);
    const history = await runtime.readHistory(row.account.id, view.revision); assert.ok(history);
    assert.deepEqual(history.movements, []);
    const loan = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs)).loan; assert.ok(loan);
    assert.equal(loan.nextScheduled, null);
    assert.deepEqual(counts(path), [1, 0, 0, 1, 1, 0, 0]);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan row and read surface reject foreign metadata, positive debt, duplicate IDs and fabricated movement', async () => fixture(async path => {
  const journal = owner(path); let fabricated = false;
  const runtime = createSharedV9AccountRuntime({ ...journal, readHistory: async id => {
    const history = await journal.readHistory(id);
    return fabricated && history ? { ...history, movements: history.movements.map(row => ({ ...row, kind: 'income' as const })) } : history;
  } }, clock);
  try {
    await runtime.initialize(); await saveLoan(runtime);
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    assert.throws(() => verifySharedV9Rows([row, row]));
    assert.throws(() => verifySharedV9Rows([{ ...row, balance: { ...row.balance, minorUnits: 1 } }]));
    assert.throws(() => verifySharedV9Rows([{ ...row, bankRevision: 0 }]));
    assert.throws(() => verifySharedV9Rows([{ ...row, cardDebt: { outstanding: row.balance, balancePayable: null } }]));
    fabricated = true;
    await assert.rejects(runtime.readHistory(row.account.id, view.revision));
    assert.equal(await runtime.readHistory(row.account.id, view.revision - 1), null);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan review interaction makes the model step and exact affirmative action necessary for Save', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); const value = loanForm(), editor = lease(runtime, () => value);
    const interaction = createLoanConfirmationInteraction(editor, value, () => value, () => true);
    assert.ok(interaction);
    const modelStep = interaction.getSnapshot(); assert.ok(modelStep);
    assert.equal(modelStep.phase, 'model');
    assert.equal(await interaction.confirm(modelStep), false);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(interaction.chooseModel(modelStep), true);
    const reviewed = interaction.getSnapshot(); assert.ok(reviewed); assert.equal(reviewed.phase, 'review');
    assert.equal(reviewed.review.statement.projectedRemainingPrincipal.minorUnits, 4926999);
    assert.equal(interaction.chooseModel(modelStep), false);
    assert.equal(await interaction.confirm({ ...reviewed }), false);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(await Promise.all([interaction.confirm(reviewed), interaction.confirm(reviewed)]), [true, false]);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved');
    assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan review dismiss and replacement lease never submit old model or confirmation callbacks', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); const value = loanForm(), first = lease(runtime, () => value);
    const old = createLoanConfirmationInteraction(first, value, () => value, () => true); assert.ok(old);
    const modelStep = old.getSnapshot(); assert.ok(modelStep); assert.equal(old.chooseModel(modelStep), true);
    const reviewStep = old.getSnapshot(); assert.ok(reviewStep);
    assert.equal(old.dismiss(modelStep), false); assert.equal(old.dismiss(reviewStep), true);
    assert.equal(first.release(), true);
    const second = lease(runtime, () => value);
    const fresh = createLoanConfirmationInteraction(second, value, () => value, () => true); assert.ok(fresh);
    assert.equal(await old.confirm(reviewStep), false);
    assert.equal(await fresh.confirm(reviewStep), false);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(second.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan review interaction rejects changed editor origin, blocked focus and unsupported schedule without staging', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); let value = loanForm(), focused = true;
    const editor = lease(runtime, () => value);
    const interaction = createLoanConfirmationInteraction(editor, value, () => value, () => focused); assert.ok(interaction);
    const modelStep = interaction.getSnapshot(); assert.ok(modelStep);
    focused = false; assert.equal(interaction.chooseModel(modelStep), false);
    focused = true; assert.equal(interaction.chooseModel(modelStep), true);
    const reviewed = interaction.getSnapshot(); assert.ok(reviewed);
    value = loanForm(loanSession(), 2);
    assert.equal(await interaction.confirm(reviewed), false);
    assert.equal(interaction.dismiss(reviewed), true);
    value = loanForm(loanSession('INR', '2025-12-09', ''));
    const unsupported = createLoanConfirmationInteraction(editor, value, () => value, () => focused); assert.ok(unsupported);
    const next = unsupported.getSnapshot(); assert.ok(next); assert.equal(unsupported.chooseModel(next), true);
    const unavailable = unsupported.getSnapshot(); assert.ok(unavailable);
    assert.deepEqual(unavailable, { phase: 'unavailable', reason: 'missing-terms' });
    assert.equal(await unsupported.confirm(unavailable), false);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan UI interaction cannot confirm a reviewed schedule after local date changes', async () => fixture(async path => {
  const journal = owner(path); let now = clock();
  const runtime = createSharedV9AccountRuntime(journal, () => new Date(now));
  try {
    await runtime.initialize(); const value = loanForm(), editor = lease(runtime, () => value);
    const interaction = createLoanConfirmationInteraction(editor, value, () => value, () => true); assert.ok(interaction);
    const modelStep = interaction.getSnapshot(); assert.ok(modelStep); assert.equal(interaction.chooseModel(modelStep), true);
    const reviewed = interaction.getSnapshot(); assert.ok(reviewed);
    now = new Date(2026, 11, 10, 12);
    assert.equal(await interaction.confirm(reviewed), false);
    assert.equal(interaction.getSnapshot(), null);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));


test('Verified Loan read terms show the attested statement, separate charges and recorded principal even after a later reopen', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); await saveLoan(runtime);
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row?.loanTerms);
    assert.equal(row.loanTerms.effectiveDate, '2026-12-09');
    const history = await runtime.readHistory(row.account.id, view.revision); assert.ok(history);
    assert.deepEqual(history.loanTerms, row.loanTerms);
    const detail = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs), '2026-12');
    const loan = detail.loan; assert.ok(loan);
    assert.equal(loan.originalPrincipal, fmt(10000000));
    assert.equal(loan.outstandingPrincipal, fmt(4926999));
    assert.equal(loan.emiAmount, fmt(500000));
    assert.equal(loan.annualRate, '12%');
    assert.equal(loan.scheduledInstallments, '12');
    assert.equal(loan.scheduledPrincipal, fmt(5073001));
    assert.equal(loan.scheduledInterest, fmt(926999));
    assert.equal(loan.scheduledPayments, fmt(6000000));
    assert.equal(loan.fees, fmt(100000)); assert.equal(loan.otherCharges, fmt(50000));
    assert.equal(loan.nextScheduled?.date, '2027-01-09');
    assert.equal(loan.nextScheduled?.paymentDiffersFromEmi, false);
    assert.equal(loan.totalInstallments, '23');
    assert.equal(loan.remainingInstallments, '11');
    assert.equal(loan.principalReduction, '50.73%');
    assert.equal(loan.principalProgress, 0.5073);
    assert.equal(loan.schedule.length, 23);
    assert.equal(loan.schedule.filter(item => item.throughConfirmation).length, 12);
    assert.deepEqual(loan.schedule.filter(item => !item.throughConfirmation).slice(0, 3).map(item => [item.installment, item.date, item.payment]),
      [[13, '2027-01-09', fmt(500000)], [14, '2027-02-09', fmt(500000)], [15, '2027-03-09', fmt(500000)]]);
    const last = loan.schedule[loan.schedule.length - 1]; assert.ok(last);
    assert.equal(last.date, '2027-11-09');
    assert.equal(last.payment, fmt(213479));
    assert.equal(last.remainingPrincipal, fmt(0));
    assert.equal(Object.hasOwn(last, 'paid'), false);
    assert.equal(detail.days.flatMap(day => day.rows).length, 1);
    const monthlyCards = buildLoanMonthlyCards(loan.schedule, detail.days);
    assert.equal(monthlyCards.length, 23);
    assert.equal(monthlyCards.flatMap(month => month.posted).length, 1);
    const december = monthlyCards.find(month => month.month === '2026-12'); assert.ok(december);
    assert.equal(december.scheduled.length, 1);
    assert.equal(december.posted.length, 1);
    assert.equal(december.posted[0]?.amount, fmt(-4926999));
    const inlineHistory = previewLoanMonthlyCards(monthlyCards);
    assert.deepEqual(inlineHistory.map(month => month.month), ['2026-12']);
    assert.deepEqual(inlineHistory[0]?.scheduled, []);
    assert.deepEqual(inlineHistory[0]?.posted, december.posted);
    assert.deepEqual(monthlyCards.flatMap(month => month.scheduled), loan.schedule);
    assert.equal(detail.monthly.total, fmt(0));
    const group = runtime.getOverview(prefs)?.groups.find(item => item.id === 'loan'); assert.ok(group);
    assert.equal(group.rows[0].amount, fmt(-4926999));
    assert.deepEqual(group.rows[0].loanOutstanding, { amount: fmt(4926999), tone: 'negative' });
    assert.deepEqual(group.totals[0].loanOutstanding, group.rows[0].loanOutstanding);
    const before = counts(path);
    assert.equal(runtime.close(), true); await journal.close();
    const restarted = createSharedV9AccountRuntime(journal, () => new Date(2027, 11, 9, 12));
    assert.equal(await restarted.initialize(), true);
    const refreshed = await restarted.readHistory(row.account.id, restarted.getSnapshot().revision); assert.ok(refreshed);
    assert.deepEqual(buildAccountDetail(row.account.id, refreshed, money => formatAccountAmount(money, prefs), '2027-12').loan, loan);
    assert.deepEqual(counts(path), before);
    assert.equal(restarted.close(), true);
  } finally { await journal.close(); }
}));

test('Compact Loan summary retains the exact differing final scheduled EMI even if display rounding hides the difference', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV9AccountRuntime(journal, () => new Date(2027, 9, 9, 12));
  try {
    await runtime.initialize(); await saveLoan(runtime);
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    const history = await runtime.readHistory(row.account.id, view.revision); assert.ok(history);
    const loan = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs)).loan; assert.ok(loan);
    assert.equal(loan.remainingInstallments, '1');
    assert.equal(loan.nextScheduled?.date, '2027-11-09');
    assert.equal(loan.nextScheduled?.payment, fmt(213479));
    assert.equal(loan.nextScheduled?.paymentDiffersFromEmi, true);
    const rounded = buildAccountDetail(row.account.id, history, () => 'Rounded').loan; assert.ok(rounded);
    assert.equal(rounded.nextScheduled?.payment, rounded.emiAmount);
    assert.equal(rounded.nextScheduled?.paymentDiffersFromEmi, true);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Loan read rejects missing or foreign terms, a wrong opening date and mismatched history metadata', async () => fixture(async path => {
  const journal = owner(path); let corrupt = false;
  const runtime = createSharedV9AccountRuntime({ ...journal, readHistory: async id => {
    const history = await journal.readHistory(id);
    return corrupt && history?.loanTerms ? { ...history, loanTerms: { ...history.loanTerms,
      terms: { ...history.loanTerms.terms, fees: null } } } : history;
  } }, clock);
  try {
    await runtime.initialize(); await saveLoan(runtime); await save(runtime, form('cash'));
    const view = runtime.getSnapshot(), row = view.rows?.find(item => item.account.type === 'loan');
    const cash = view.rows?.find(item => item.account.type === 'cash');
    assert.ok(row?.loanTerms); assert.ok(cash);
    const terms = row.loanTerms;
    assert.throws(() => verifySharedV9Rows([{ ...row, loanTerms: undefined }]));
    assert.throws(() => verifySharedV9Rows([{ ...cash, loanTerms: terms }]));
    assert.throws(() => projectLoanReadTerms(row.account, row.balance, { ...terms, accountId: cash.account.id }));
    assert.throws(() => projectLoanReadTerms(row.account, row.balance, { ...terms, effectiveDate: '2027-01-09' }));
    const history = await runtime.readHistory(row.account.id, view.revision); assert.ok(history);
    assert.throws(() => buildAccountDetail(row.account.id, { ...history, movements: history.movements.map(item =>
      ({ ...item, effectiveDate: '2026-12-08' })) }, money => formatAccountAmount(money, prefs)));
    corrupt = true;
    await assert.rejects(runtime.readHistory(row.account.id, view.revision));
    assert.equal(await runtime.readHistory(row.account.id, view.revision - 1), null);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Same-balance Loan metadata mismatch prevents acknowledgement and retries only verified refresh', async () => fixture(async path => {
  const journal = owner(path); let corrupt = false, stages = 0, commits = 0, acks = 0;
  const runtime = createSharedV9AccountRuntime({ ...journal,
    stage: async command => { stages++; return journal.stage(command); },
    commit: async command => { commits++; return journal.commit(command); },
    acknowledge: async command => { acks++; return journal.acknowledge(command); },
    list: async () => (await journal.list()).map(row => corrupt && row.loanTerms ? { ...row,
      loanTerms: { ...row.loanTerms, terms: { ...row.loanTerms.terms, fees: null } } } : row),
  }, clock);
  try {
    await runtime.initialize();
    const value = loanForm(), editor = lease(runtime, () => value), preview = review(editor, value);
    corrupt = true; await editor.confirmLoan(preview, true);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved-refresh-failed');
    assert.equal((await journal.inspect()).create.status, 'committed');
    assert.deepEqual([stages, commits, acks], [1, 1, 0]);
    assert.equal(runtime.getOverview(prefs), null);
    corrupt = false; assert.equal(await editor.retryRefresh(), true);
    assert.deepEqual([stages, commits, acks], [1, 1, 1]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Valid Investment entered terms do not admit financial Save in the existing V9 owner', async () => fixture(async path => {
  const journal = owner(path); let stages = 0, commits = 0, acks = 0;
  const runtime = createSharedV9AccountRuntime({ ...journal,
    stage: async command => { stages++; return journal.stage(command); },
    commit: async command => { commits++; return journal.commit(command); },
    acknowledge: async command => { acks++; return journal.acknowledge(command); },
  }, clock);
  try {
    await runtime.initialize();
    let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'investment', today: '2026-12-09' }, prefs);
    session = updateAccountSetup(session, { type: 'name', group: 'investment', formRevision: session.formRevision, value: 'Synthetic Investment' }, prefs);
    session = updateAccountSetup(session, { type: 'investment.amount', currency: 'INR', formRevision: session.formRevision,
      moneyRevision: session.moneyRevisions.investment, value: '1000.25' }, prefs);
    session = updateAccountSetup(session, { type: 'investment.tenure', value: '12' }, prefs);
    assert.equal(validateInvestmentForm(investmentFormContext(session, ['INR', 'USD'], 1, true))?.terms.amount.minorUnits, 100025);
    const form = sharedV9FormContext(session, ['INR', 'USD'], 1, true);
    const editor = lease(runtime, () => form);
    assert.equal(editor.reviewLoan(form, model), null);
    // A handled invalid editor action is not a successful financial Save.
    assert.equal(await editor.save(form), true);
    assert.equal(runtime.getSnapshot().editor?.status, 'invalid');
    assert.deepEqual([stages, commits, acks], [0, 0, 0]);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(runtime.getSnapshot().rows, []);
    assert.equal(editor.release(), true);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));
