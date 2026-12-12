import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createSharedV10AccountRuntime, sharedV10FormContext, verifySharedV10Rows, verifySharedV10Result, type SharedV10FormContext } from '../../src/features/accounts/application/shared-v10-account-runtime';
import { createInvestmentConfirmationInteraction, investmentReviewOrigin as investmentReviewOriginForTest } from '../../src/features/accounts/application/investment-confirmation-interaction';
import { validateSharedV8Form as validateSharedV8FormForTest } from '../../src/features/accounts/application/shared-v8-account-runtime';
import { parseMoney } from '../../src/domain/money/parser';
import { buildAccountDetail } from '../../src/features/accounts/account-detail-model';
import { buildPostedMovementMonths } from '../../src/features/accounts/account-monthly-history';
import { buildAccountOverview, formatAccountAmount, type AccountOverview } from '../../src/features/accounts/account-overview';
import type { SharedAccountHistory } from '../../src/features/accounts/application/account-history';
import type { SharedV10CreateCommand } from '../../src/features/accounts/application/shared-v6-account-repository';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import { BASIC_INVESTMENT_OPENING_MODEL } from '../../src/domain/accounts/investment/basic-opening';
import { captureBasicInvestmentCreateSnapshot } from '../../src/domain/accounts/investment/create-codec';
import { captureInvestmentReadTerms, projectInvestmentReadTerms } from '../../src/domain/accounts/investment/read-terms';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { createIsolatedSharedV10AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { createGuardedInvestmentFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedV10AccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { createIntegratedAccountScreenAdapter } from '../../src/features/accounts/integrated-account-screen-adapter';
import { createIntegratedAccountCompositionNavigation } from '../../src/features/accounts/integrated-account-composition-navigation';
import { buildIntegratedAccountOverviewPresentation } from '../../src/features/accounts/integrated-account-overview-presentation';
import { bindIntegratedAccountDetail } from '../../src/features/accounts/integrated-account-detail-binding';
import { bindIntegratedManageAccounts, type IntegratedManagementList, type IntegratedManagementTarget, type ReadOnlyManagementGroup } from '../../src/features/accounts/integrated-manage-accounts-binding';
import { createSettingsNavigationGate } from '../../src/features/settings/settings-navigation';
import { bindIntegratedAddAccount } from '../../src/features/accounts/integrated-add-account-binding';
import { createLoanConfirmationInteraction, loanReviewOrigin as loanReviewOriginForTest } from '../../src/features/accounts/application/loan-confirmation-interaction';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';
import { createAmountKeypadSession, type AmountKeypadPublication, type AmountKeypadTarget } from '../../src/shared/ui/amount-keypad-session';
import type { EditorInputHandle } from '../../src/shared/ui/editor-input-focus';
import { prepareAccountKeypadAmount, isAccountAmountSaveRender, type AccountAmountField } from '../../src/features/accounts/account-amount-save';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const clock = () => new Date(2026, 11, 9, 12);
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

const model = BASIC_INVESTMENT_OPENING_MODEL;
type Runtime = ReturnType<typeof createSharedV10AccountRuntime>;
function lease(runtime: Runtime, read: () => SharedV10FormContext) {
  const editor = runtime.attachEditor(read); assert.ok(editor); return editor;
}
async function save(runtime: Runtime, value: SharedV10FormContext) {
  const editor = lease(runtime, () => value);
  assert.equal(await editor.save(value), true);
  assert.equal(runtime.getSnapshot().editor?.status, 'saved');
  assert.equal(editor.release(), true);
}
const owner = (path: string) => createIsolatedSharedV10AccountOwner(async () => driver(path));
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-v10-runtime-'));
  try {
    const path = join(dir, 'synthetic.db');
    const migration = createGuardedInvestmentFixtureDatabase(async () => driver(path));
    try { await migration.initialize(); } finally { await migration.close(); }
    await work(path);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
function counts(path: string) {
  const db = new DatabaseSync(path);
  try { return ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'investment_create_evidence',
    'pending_account_create', 'pending_bank_lifecycle'].map(table => Number(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n)); }
  finally { db.close(); }
}
function investmentSession(amount = '1000.25', currency: 'INR' | 'USD' = 'INR', startDate = '2025-12-09', tenure = '12') {
  let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'investment', today: startDate }, prefs);
  session = updateAccountSetup(session, { type: 'name', group: 'investment', formRevision: session.formRevision, value: 'Synthetic Investment' }, prefs);
  if (currency !== 'INR') session = updateAccountSetup(session, { type: 'currency', group: 'investment', value: currency, currency: 'INR',
    formRevision: session.formRevision, moneyRevision: session.moneyRevisions.investment }, prefs);
  session = updateAccountSetup(session, { type: 'investment.amount', currency, formRevision: session.formRevision,
    moneyRevision: session.moneyRevisions.investment, value: amount }, prefs);
  return updateAccountSetup(session, { type: 'investment.tenure', value: tenure }, prefs);
}
const form = (session = investmentSession(), revision = 1, ready = true, currencies: readonly string[] = ['INR', 'USD']) =>
  sharedV10FormContext(session, currencies, revision, ready);
function review(editor: ReturnType<typeof lease>, value: SharedV10FormContext) {
  const result = editor.reviewInvestment(value, model);
  assert.equal(result?.status, 'confirmation-required');
  return result;
}
async function saveInvestment(runtime: Runtime, value = form()) {
  const editor = lease(runtime, () => value), preview = review(editor, value);
  assert.equal(await editor.confirmInvestment(preview, true), true);
  assert.equal(runtime.getSnapshot().editor?.status, 'saved');
  assert.equal(editor.release(), true);
}

for (const [group, field, input, evaluated] of [
  ['cash', 'openingAmount', '5000', false], ['cash', 'openingAmount', '5000.50', false],
  ['cash', 'openingAmount', '5000+200', true], ['bank', 'openingAmount', '-500', false],
  ['wallet', 'openingAmount', '5000.50', false], ['credit-card', 'outstandingAmount', '250.50', false],
  ['credit-card', 'creditLimit', '5000.50', false], ['loan', 'principal', '150000', false],
  ['loan', 'emiAmount', '6000', false], ['loan', 'fees', '50', false],
  ['loan', 'otherCharges', '25', false], ['investment', 'amount', '2500.50', false],
] as const) test('D04.6b.3 verified direct Save ' + group + ':' + field + ':' + input, async () => fixture(async path => {
  const persistence = owner(path), runtime = createSharedV10AccountRuntime(persistence, clock);
  try {
    await runtime.initialize();
    let before = group === 'loan' ? loanSession() : group === 'investment' ? investmentSession() : setup(group);
    if (group === 'loan' && (field === 'fees' || field === 'otherCharges')) before = updateAccountSetup(before, { type: 'loan.details.toggle' }, prefs);
    const draft = before.drafts[group]!;
    let publication: AmountKeypadPublication = { session: null, revision: 0 }, focused = true;
    const keypad = createAmountKeypadSession(next => { publication = next; });
    const target: AmountKeypadTarget = { id: 'synthetic-native-input', field: field as AccountAmountField,
      formKey: group + ':' + draft.currency + ':' + before.moneyRevisions[group] + ':' + before.formRevision,
      value: (draft as unknown as Record<string, string>)[field], label: 'Synthetic amount',
      policy: { currency: draft.currency, allowNegative: group === 'bank' },
      input: { isFocused: () => focused, blur: () => { focused = false; } } as unknown as EditorInputHandle,
      isCurrent: () => true, apply: () => { throw Error('Use the verified prospective form application'); } };
    keypad.setEnabled(true); keypad.setFocused(true); keypad.open(target); keypad.replace(target, input);
    if (evaluated) keypad.press(target, '=');
    const proposal = keypad.proposeSave(publication.session!); assert.ok(proposal);
    const next = prepareAccountKeypadAmount(before, prefs, target, proposal.amount); assert.ok(next);
    let applied = before;
    const application = keypad.applyForSave(proposal, () => { applied = next; return true; }); assert.ok(application);
    assert.equal(applied, next); assert.equal(publication.session, null);
    assert.equal(keypad.applyForSave(proposal, () => { throw Error('Duplicate application'); }), null);
    let admitted = 0, write: Promise<boolean> | null = null;
    const duplicates: Promise<boolean>[] = [];
    const nextForm = form(next, 2);
    const expectedOrigin = nextForm.kind === 'loan' ? loanReviewOriginForTest(nextForm) : nextForm.kind === 'investment'
      ? investmentReviewOriginForTest(nextForm) : validateSharedV8FormForTest(nextForm)?.origin ?? null;
    assert.ok(expectedOrigin);
    const expected = { session: next, preferences: prefs, editRevision: 2, origin: expectedOrigin, owner: runtime, focus: {} };
    assert.equal(isAccountAmountSaveRender(expected, { ...expected, session: before, editRevision: 1, latestEdit: 2, origin: null, mounted: true, focused: true }), false);
    const saveLatest = () => {
      admitted++;
      const editor = lease(runtime, () => nextForm);
      if (nextForm.kind === 'loan') {
        const interaction = createLoanConfirmationInteraction(editor, nextForm, () => nextForm, () => true); assert.ok(interaction);
        const initial = interaction.getSnapshot(); assert.ok(initial); assert.equal(initial.phase, 'model');
        assert.equal(counts(path)[0], 0); assert.equal(interaction.chooseModel(initial), true);
        const review = interaction.getSnapshot(); assert.ok(review); assert.equal(review.phase, 'review'); assert.equal(counts(path)[0], 0);
        write = interaction.confirm(review); duplicates.push(interaction.confirm(review));
      } else if (nextForm.kind === 'investment') {
        const interaction = createInvestmentConfirmationInteraction(editor, nextForm, () => nextForm, () => true); assert.ok(interaction);
        const review = interaction.getSnapshot(); assert.ok(review); assert.equal(review.phase, 'investment-review');
        assert.equal(counts(path)[0], 0);
        write = interaction.confirm(review); duplicates.push(interaction.confirm(review));
      } else {
        write = editor.save(nextForm); duplicates.push(editor.save(nextForm));
      }
    };
    assert.equal(keypad.finishSave(application, true, saveLatest), false); assert.equal(counts(path)[0], 0);
    keypad.rendered({ session: null, revision: 0 }); assert.equal(keypad.finishSave(application, true, saveLatest), false);
    keypad.rendered(publication);
    const verified = isAccountAmountSaveRender(expected, { ...expected, latestEdit: 2, mounted: true, focused: true }); assert.equal(verified, true);
    assert.equal(keypad.finishSave(application, verified, saveLatest), true);
    assert.equal(keypad.finishSave(application, verified, saveLatest), false); assert.equal(admitted, 1); assert.ok(write);
    assert.equal(await write, true); assert.equal(runtime.getSnapshot().editor?.status, 'saved');
    assert.deepEqual(await Promise.all(duplicates), [false]);
    const after = counts(path); assert.equal(after[0], 1); assert.equal(after[3], 1);
    assert.equal((next.drafts[group] as unknown as Record<string, string>)[field], proposal.amount);
    assert.equal(runtime.getSnapshot().rows?.length, 1);
    if (field === 'openingAmount' || field === 'amount' || field === 'outstandingAmount') {
      const units = parseMoney('INR', proposal.amount, group === 'bank').minorUnits;
      assert.equal(runtime.getSnapshot().rows?.[0].balance.minorUnits, group === 'credit-card' ? -units : units);
    }
    // Loan balance is its attested remaining principal, not the entered original
    // amount. Verify new entered terms without changing amortization semantics.
    if (group === 'loan' && (field === 'principal' || field === 'emiAmount' || field === 'fees' || field === 'otherCharges'))
      assert.equal(runtime.getSnapshot().rows?.[0].loanTerms?.terms[field]?.minorUnits, parseMoney('INR', proposal.amount).minorUnits);
    if (group === 'credit-card' && field === 'creditLimit')
      assert.equal(runtime.getSnapshot().rows?.[0].outstandingCardMetadata?.creditLimit.minorUnits, parseMoney('INR', proposal.amount).minorUnits);
  } finally { await persistence.close(); }
}));

test('V10 uses one shared editor across all six groups and preserves existing Loan confirmation', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV10AccountRuntime(journal, clock);
  try {
    assert.equal(await runtime.initialize(), true);
    for (const group of ['cash', 'bank', 'credit-card', 'wallet'] as const) await save(runtime, form(setup(group)));
    const loanValue = form(loanSession()), loanEditor = lease(runtime, () => loanValue);
    assert.equal(await loanEditor.save(loanValue), false);
    const preview = loanEditor.reviewLoan(loanValue, BASIC_LOAN_CALCULATION_MODEL);
    assert.equal(preview?.status, 'confirmation-required');
    assert.equal(await loanEditor.confirmLoan(preview, true), true);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved');
    assert.equal(loanEditor.release(), true);
    await saveInvestment(runtime);
    const rows = runtime.getSnapshot().rows; assert.ok(rows);
    assert.deepEqual(rows.map(row => row.account.type).sort(), ['bank', 'cash', 'credit-card', 'investment', 'loan', 'wallet']);
    assert.equal(rows.find(row => row.account.type === 'loan')?.balance.minorUnits, -4926999);
    const row = rows.find(row => row.account.type === 'investment'); assert.ok(row);
    assert.equal(row.balance.minorUnits, 100025);
    assert.equal(row.investmentTerms?.terms.tenureMonths, 12);
    assert.equal(row.investmentTerms?.effectiveDate, '2026-12-09');
    assert.deepEqual((await journal.readHistory(row.account.id))?.movements.map(m => [m.kind, m.money.minorUnits]), [['opening', 100025]]);
    assert.deepEqual(counts(path), [6, 6, 6, 6, 1, 0, 0]);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

for (const zero of [false, true]) {
  test('V10 confirmed ' + (zero ? 'zero' : 'positive') + ' Investment preserves exact position and original dates after restart', async () => fixture(async path => {
    const journal = owner(path), runtime = createSharedV10AccountRuntime(journal, clock);
    try {
      await runtime.initialize();
      const value = form(investmentSession(zero ? '0' : '1000.25', 'USD', '2025-12-09', zero ? '' : '0'));
      await saveInvestment(runtime, value);
      const before = runtime.getSnapshot().rows; assert.ok(before);
      const row = before[0]; assert.ok(row.investmentTerms);
      assert.deepEqual(row.balance, { currency: 'USD', minorUnits: zero ? 0 : 100025 });
      assert.equal(row.investmentTerms.terms.startDate, '2025-12-09');
      assert.equal(row.investmentTerms.terms.tenureMonths, zero ? null : 0);
      assert.deepEqual(counts(path), [1, zero ? 0 : 1, zero ? 0 : 1, 1, 1, 0, 0]);
      assert.equal(runtime.close(), true); await journal.close();
      const restarted = createSharedV10AccountRuntime(journal, () => new Date(2028, 0, 1, 12));
      assert.equal(await restarted.initialize(), true);
      assert.deepEqual(restarted.getSnapshot().rows, before);
      assert.equal(restarted.close(), true);
    } finally { await journal.close(); }
  }));
}

test('Investment ordinary Save, fabricated or superseded review, decline and stale raw origin never stage', async () => fixture(async path => {
  const journal = owner(path); let stages = 0;
  const runtime = createSharedV10AccountRuntime({ ...journal, stage: async command => { stages++; return journal.stage(command); } }, clock);
  try {
    await runtime.initialize(); const original = form(); let current = original;
    const editor = lease(runtime, () => current);
    assert.equal(runtime.attachEditor(() => form(setup('cash'))), null);
    assert.equal(await editor.save(original), false);
    const first = review(editor, original), second = review(editor, original);
    assert.equal(await editor.confirmInvestment(first, true), false);
    assert.equal(await editor.confirmInvestment({ ...second }, true), false);
    assert.equal(await editor.confirmLoan(second as unknown as Parameters<typeof editor.confirmLoan>[0], true), false);
    assert.equal(await editor.confirmInvestment(second, false), false);
    assert.equal(await editor.confirmInvestment(second, true), false);
    const stale = review(editor, original);
    current = form(investmentSession(), 2);
    assert.equal(await editor.confirmInvestment(stale, true), false);
    assert.equal(editor.reviewInvestment(original, model), null);
    current = form(investmentSession(), 3, false);
    assert.equal(editor.reviewInvestment(current, model), null);
    assert.equal(stages, 0);
    current = original;
    const fresh = review(editor, original);
    assert.deepEqual(await Promise.all([editor.confirmInvestment(fresh, true), editor.confirmInvestment(fresh, true)]), [true, false]);
    assert.equal(stages, 1);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Investment confirmation is bound to its lease, local date and exact origin through command preparation', async () => fixture(async path => {
  const journal = owner(path); let now = clock(), stages = 0;
  const runtime = createSharedV10AccountRuntime({ ...journal, stage: async command => { stages++; return journal.stage(command); } }, () => new Date(now));
  try {
    await runtime.initialize(); const value = form(), first = lease(runtime, () => value);
    const old = review(first, value); assert.equal(first.detach(), true);
    const second = lease(runtime, () => value), prior = review(second, value);
    assert.equal(await second.confirmInvestment(old, true), false);
    now = new Date(2026, 11, 10, 12);
    assert.equal(await second.confirmInvestment(prior, true), false);
    const sameDay = review(second, value);
    const stop = runtime.subscribe(() => {
      if (runtime.getSnapshot().editor?.status === 'preparing') now = new Date(2026, 11, 11, 12);
    });
    try { await second.confirmInvestment(sameDay, true); } finally { stop(); }
    assert.equal(stages, 0);
    assert.equal(runtime.getSnapshot().editor?.status, 'invalid');
    assert.equal(second.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Investment review refuses future start, unsupported model, disabled currency and blocked interaction', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV10AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); let value = form(); const editor = lease(runtime, () => value);
    assert.deepEqual(editor.reviewInvestment(value, 'market-value'), { status: 'unavailable', reason: 'unsupported-model' });
    value = form(investmentSession('1000.25', 'INR', '2027-01-01'));
    const unavailable = createInvestmentConfirmationInteraction(editor, value, () => value, () => true); assert.ok(unavailable);
    const state = unavailable.getSnapshot(); assert.ok(state);
    assert.deepEqual(state, { phase: 'investment-unavailable', reason: 'before-start' });
    assert.equal(await unavailable.confirm(state), false);
    assert.equal(unavailable.dismiss(state), true);
    value = form(investmentSession('1000.25', 'USD'), 2, true, ['INR']);
    assert.equal(editor.reviewInvestment(value, model), null);
    value = form(investmentSession(), 3, false);
    assert.equal(editor.reviewInvestment(value, model), null);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Investment UI review is non-posting until exact affirmative action; stale and duplicate callbacks are rejected', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV10AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); let value = form(), focused = true;
    const first = lease(runtime, () => value);
    const old = createInvestmentConfirmationInteraction(first, value, () => value, () => focused); assert.ok(old);
    const oldState = old.getSnapshot(); assert.ok(oldState); assert.equal(oldState.phase, 'investment-review');
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(old.dismiss(oldState), true);
    assert.equal(await first.confirmInvestment(oldState.review, true), false);
    assert.equal(first.release(), true);
    const second = lease(runtime, () => value);
    const changed = createInvestmentConfirmationInteraction(second, value, () => value, () => focused); assert.ok(changed);
    const stale = changed.getSnapshot(); assert.ok(stale);
    focused = false; assert.equal(await changed.confirm(stale), false);
    focused = true; value = form(investmentSession(), 2);
    assert.equal(await changed.confirm(stale), false); assert.equal(changed.dismiss(stale), true);
    const fresh = createInvestmentConfirmationInteraction(second, value, () => value, () => focused); assert.ok(fresh);
    const current = fresh.getSnapshot(); assert.ok(current); assert.equal(current.phase, 'investment-review');
    assert.equal(await old.confirm(oldState), false);
    assert.equal(await fresh.confirm(oldState), false);
    assert.equal(await fresh.confirm({ ...current }), false);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(await Promise.all([fresh.confirm(current), fresh.confirm(current)]), [true, false]);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved');
    assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    assert.equal(second.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Same-balance Investment terms mismatch prevents acknowledgment and retries verified refresh only', async () => fixture(async path => {
  const journal = owner(path); let corrupt = false, stages = 0, commits = 0, acks = 0;
  const runtime = createSharedV10AccountRuntime({ ...journal,
    stage: async command => { stages++; return journal.stage(command); },
    commit: async command => { commits++; return journal.commit(command); },
    acknowledge: async command => { acks++; return journal.acknowledge(command); },
    list: async () => (await journal.list()).map(row => corrupt && row.investmentTerms ? { ...row,
      investmentTerms: { ...row.investmentTerms, terms: { ...row.investmentTerms.terms, tenureMonths: null } } } : row),
  }, clock);
  try {
    await runtime.initialize(); const value = form(), editor = lease(runtime, () => value), preview = review(editor, value);
    corrupt = true; await editor.confirmInvestment(preview, true);
    assert.equal(runtime.getSnapshot().editor?.status, 'saved-refresh-failed');
    assert.equal((await journal.inspect()).create.status, 'committed');
    assert.deepEqual([stages, commits, acks], [1, 1, 0]);
    assert.equal(await editor.confirmInvestment(preview, true), false);
    corrupt = false; assert.equal(await editor.retryRefresh(), true);
    assert.deepEqual([stages, commits, acks], [1, 1, 1]);
    assert.equal(editor.release(), true); assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

for (const action of ['stage', 'commit'] as const) {
  test('Lost Investment ' + action + ' response reopens with exact retained recovery and never regenerates identity', async () => fixture(async path => {
    const journal = owner(path);
    const runtime = createSharedV10AccountRuntime({ ...journal,
      stage: async command => { const result = await journal.stage(command); if (action === 'stage') throw Error('Lost response'); return result; },
      commit: async command => { const result = await journal.commit(command); if (action === 'commit') throw Error('Lost response'); return result; },
    }, clock);
    try {
      await runtime.initialize(); const value = form(), editor = lease(runtime, () => value), preview = review(editor, value);
      await editor.confirmInvestment(preview, true);
      assert.equal(runtime.getSnapshot().editor?.status, 'recovery-required');
      const observed = (await journal.inspect()).create;
      assert.equal(observed.status, action === 'stage' ? 'prepared' : 'committed');
      assert.equal(editor.detach(), true); assert.equal(runtime.close(), true); await journal.close();
      const restarted = createSharedV10AccountRuntime(journal, () => new Date(2026, 11, 10, 12));
      assert.equal(await restarted.initialize(), true);
      const pending = restarted.getSnapshot().recovery; assert.ok(pending);
      assert.deepEqual(pending, observed);
      assert.equal(restarted.attachEditor(() => value), null);
      if (pending.status === 'prepared') assert.equal(await restarted.recover('resume', pending), true);
      const committed = restarted.getSnapshot().recovery; assert.ok(committed); assert.equal(committed.status, 'committed');
      assert.equal(committed.command.kind, 'investment');
      const snapshot = captureBasicInvestmentCreateSnapshot(committed.command);
      assert.equal(snapshot.command.effectiveDate, '2026-12-09');
      assert.deepEqual(snapshot.plan.baseline.openingAmount, { currency: 'INR', minorUnits: 100025 });
      assert.equal(await restarted.recover('acknowledge', committed), true);
      assert.deepEqual(restarted.getSnapshot().rows?.[0].investmentTerms, captureInvestmentReadTerms(snapshot.plan));
      assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
      assert.equal(restarted.close(), true);
    } finally { await journal.close(); }
  }));
}

test('V10 read admission rejects missing, foreign, negative, invalid tenure and mismatched Investment evidence', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV10AccountRuntime(journal, clock);
  try {
    await runtime.initialize(); await saveInvestment(runtime);
    const row = runtime.getSnapshot().rows?.[0]; assert.ok(row?.investmentTerms);
    const terms = row.investmentTerms;
    assert.deepEqual(projectInvestmentReadTerms(row.account, row.balance, terms), terms);
    for (const changed of [{ ...row, investmentTerms: undefined }, { ...row, balance: { ...row.balance, minorUnits: -1 } },
      { ...row, balance: { ...row.balance, minorUnits: 1 } },
      { ...row, investmentTerms: { ...terms, accountId: 'foreign' } },
      { ...row, investmentTerms: { ...terms, effectiveDate: '2024-12-09' } },
      { ...row, investmentTerms: { ...terms, terms: { ...terms.terms, tenureMonths: 1000 } } },
      { ...row, paymentModes: [{ id: 'foreign', kind: 'upi' as const, name: 'Foreign' }] }]) {
      assert.throws(() => verifySharedV10Rows([changed]));
    }
    assert.throws(() => verifySharedV10Rows([row, row]));
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('Exact acknowledged Investment repository replay retains original result and never posts or clears a new marker', async () => fixture(async path => {
  const journal = owner(path), stagedCommands: SharedV10CreateCommand[] = [];
  const first = createSharedV10AccountRuntime({ ...journal, stage: async command => {
    stagedCommands.push(command); return journal.stage(command);
  } }, clock);
  try {
    await first.initialize(); await saveInvestment(first);
    const before = first.getSnapshot().rows; assert.ok(before);
    const original = stagedCommands[0]; assert.ok(original);
    assert.equal(first.close(), true); await journal.close();
    await journal.initialize();
    assert.deepEqual(await journal.stage(original), { status: 'replayed', accountId: original.accountId });
    const rows = await journal.list(); verifySharedV10Result(rows, original, original.accountId);
    assert.deepEqual(rows, before);
    assert.deepEqual(await journal.inspect(), { create: { status: 'empty' }, bankLifecycle: { status: 'empty' } });
    assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
  } finally { await journal.close(); }
}));

test('Verified V10 Investment list/detail retains original position, zero, currency totals and no monthly flows across restart', async () => fixture(async path => {
  const journal = owner(path), runtime = createSharedV10AccountRuntime(journal, clock);
  try {
    await runtime.initialize();
    await save(runtime, form(setup('cash', '100')));
    await saveInvestment(runtime, form(investmentSession('1000.25', 'INR', '2025-12-09', '36')));
    await saveInvestment(runtime, form(investmentSession('0', 'USD', '2025-12-09', '')));
    await saveInvestment(runtime, form(investmentSession('50.50', 'USD', '2025-12-09', '0')));
    const loanValue = form(loanSession()), loanEditor = lease(runtime, () => loanValue);
    const preview = loanEditor.reviewLoan(loanValue, BASIC_LOAN_CALCULATION_MODEL);
    assert.equal(preview?.status, 'confirmation-required');
    assert.equal(await loanEditor.confirmLoan(preview, true), true);
    assert.equal(loanEditor.release(), true);
    const before = runtime.getSnapshot().rows; assert.ok(before);
    const fmt = (minorUnits: number, currency: 'INR' | 'USD' = 'INR') => formatAccountAmount({ currency, minorUnits }, prefs);
    const overview = runtime.getOverview(prefs); assert.ok(overview);
    const group = overview.groups.find(g => g.id === 'investment'); assert.ok(group);
    assert.equal(group.rows.length, 3);
    assert.ok(group.rows.every(row => row.investmentRecorded === true));
    assert.deepEqual(group.totals.map(row => [row.currency, row.amount, row.investmentRecorded]),
      [['INR', fmt(100025), true], ['USD', fmt(5050, 'USD'), true]]);
    assert.deepEqual(overview.summaries.map(row => [row.currency, row.assets, row.liabilities, row.netWorth]),
      [['INR', fmt(110025), fmt(4926999), fmt(-4816974)], ['USD', fmt(5050, 'USD'), fmt(0, 'USD'), fmt(5050, 'USD')]]);
    assert.equal(runtime.close(), true); await journal.close();
    const later = createSharedV10AccountRuntime(journal, () => new Date(2028, 0, 1, 12));
    assert.equal(await later.initialize(), true);
    assert.deepEqual(later.getSnapshot().rows, before);
    assert.deepEqual(later.getOverview(prefs), overview);
    for (const row of before.filter(row => row.account.type === 'investment')) {
      const history = await later.readHistory(row.account.id, later.getSnapshot().revision); assert.ok(history);
      assert.deepEqual(history.investmentTerms, row.investmentTerms);
      const detail = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs), '2028-01');
      assert.deepEqual(detail.investment, { recordedPosition: formatAccountAmount(row.balance, prefs), startDate: '2025-12-09',
        confirmedAsOf: '2026-12-09', tenure: row.balance.minorUnits === 0 ? null : row.account.currency === 'INR' ? '36 months' : '0 months' });
      assert.equal(detail.monthly.deposit, fmt(0, row.account.currency as 'INR' | 'USD'));
      assert.equal(detail.monthly.withdraw, detail.monthly.deposit); assert.equal(detail.monthly.total, detail.monthly.deposit);
      assert.equal(detail.days.length, row.balance.minorUnits === 0 ? 0 : 1);
      const months = buildPostedMovementMonths(detail.days);
      assert.equal(months.length, row.balance.minorUnits === 0 ? 0 : 1);
      assert.equal(months.flatMap(month => month.posted).length, detail.days.length);
      if (detail.days.length) {
        assert.equal(months[0]?.month, '2026-12');
        assert.equal(months[0]?.posted[0]?.label, 'Recorded Opening Position');
        assert.equal(months[0]?.posted[0]?.amount, detail.balance);
        assert.equal(months[0]?.posted[0]?.date, '2026-12-09');
        assert.equal(detail.days[0].date, '2026-12-09');
        assert.equal(detail.days[0].rows[0].label, 'Recorded Opening Position');
        assert.equal(detail.days[0].rows[0].amount, detail.balance);
        assert.equal(detail.days[0].rows[0].runningBalance, detail.balance);
        const openingMonth = buildAccountDetail(row.account.id, history, money => formatAccountAmount(money, prefs), '2026-12');
        assert.equal(openingMonth.monthly.total, detail.monthly.total);
      }
    }
    assert.equal(later.close(), true);
  } finally { await journal.close(); }
}));

test('Investment read boundary rejects foreign/missing terms, same balance changed tenure, wrong date and fabricated movements', async () => fixture(async path => {
  const journal = owner(path);
  let mutate = (history: SharedAccountHistory): SharedAccountHistory => history;
  const runtime = createSharedV10AccountRuntime({ ...journal, async readHistory(id) {
    const history = await journal.readHistory(id);
    return history && mutate(history);
  } }, clock);
  try {
    await runtime.initialize(); await saveInvestment(runtime); await save(runtime, form(setup('cash')));
    const view = runtime.getSnapshot(), row = view.rows?.find(row => row.account.type === 'investment'); assert.ok(row?.investmentTerms);
    const id = row.account.id, terms = row.investmentTerms;
    const actual = await runtime.readHistory(id, view.revision); assert.ok(actual);
    for (const bad of [
      (h: SharedAccountHistory) => ({ ...h, investmentTerms: undefined }),
      (h: SharedAccountHistory) => ({ ...h, investmentTerms: { ...terms, accountId: 'foreign' } }),
      (h: SharedAccountHistory) => ({ ...h, investmentTerms: { ...terms, terms: { ...terms.terms, tenureMonths: null } } }),
      (h: SharedAccountHistory) => ({ ...h, movements: h.movements.map(m => ({ ...m, effectiveDate: '2026-12-08' })) }),
      (h: SharedAccountHistory) => ({ ...h, movements: h.movements.map(m => ({ ...m, kind: 'income' as const })) }),
      (h: SharedAccountHistory) => ({ ...h, movements: [...h.movements, { ...h.movements[0], id: 'extra', kind: 'income' as const, money: { currency: h.balance.currency, minorUnits: 1 } },
        { ...h.movements[0], id: 'extra2', kind: 'expense' as const, money: { currency: h.balance.currency, minorUnits: -1 } }] }),
    ]) {
      mutate = bad;
      await assert.rejects(runtime.readHistory(id, view.revision));
    }
    const cash = view.rows?.find(row => row.account.type === 'cash'); assert.ok(cash);
    mutate = h => ({ ...h, investmentTerms: terms });
    await assert.rejects(runtime.readHistory(cash.account.id, view.revision));
    mutate = h => h;
    assert.deepEqual(await runtime.readHistory(id, view.revision), actual);
    assert.throws(() => buildAccountOverview([row, { ...row, account: { ...row.account, id: 'sample' }, investmentTerms: undefined }], prefs.mainCode, m => String(m.minorUnits)));
    assert.deepEqual(counts(path), [2, 2, 2, 2, 1, 0, 0]);
    assert.equal(runtime.close(), true);
  } finally { await journal.close(); }
}));

test('V10 verified history refuses stale asynchronous selection and hides list/detail during an attached editor', async () => fixture(async path => {
  const journal = owner(path);
  let releaseRead = () => {}, notifyRead = () => {};
  let block = false;
  const gate = new Promise<void>(resolve => { releaseRead = resolve; });
  const entered = new Promise<void>(resolve => { notifyRead = resolve; });
  const runtime = createSharedV10AccountRuntime({ ...journal, async readHistory(id) {
    const history = await journal.readHistory(id);
    if (block) { notifyRead(); await gate; }
    return history;
  } }, clock);
  try {
    await runtime.initialize(); await saveInvestment(runtime);
    const view = runtime.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    block = true;
    const pending = runtime.readHistory(row.account.id, view.revision);
    await entered;
    assert.equal(await runtime.refresh(), true);
    releaseRead();
    assert.equal(await pending, null);
    block = false;
    assert.equal(await runtime.readHistory(row.account.id, view.revision), null);
    const current = runtime.getSnapshot();
    assert.ok(await runtime.readHistory(row.account.id, current.revision));
    const editor = lease(runtime, () => form());
    assert.equal(runtime.getOverview(prefs), null);
    assert.equal(await runtime.readHistory(row.account.id, current.revision), null);
    assert.equal(editor.release(), true);
    assert.ok(runtime.getOverview(prefs));
    assert.equal(runtime.close(), true);
  } finally { releaseRead(); await journal.close(); }
}));

// M09: an independent new editor does not own the earlier operation merely
// because its synthetic clock/sequence happens to regenerate the same IDs.
type CollisionGroup = 'cash' | 'bank' | 'credit-card' | 'wallet' | 'loan' | 'investment';
function collisionForm(group: CollisionGroup): SharedV10FormContext {
  return group === 'loan' ? form(loanSession()) : group === 'investment' ? form() : form(setup(group));
}
async function submitFresh(runtime: Runtime, group: CollisionGroup, value: SharedV10FormContext) {
  const editor = lease(runtime, () => value);
  if (group === 'investment') {
    const preview = review(editor, value);
    assert.equal(await editor.confirmInvestment(preview, true), true);
  } else if (group === 'loan') {
    const preview = editor.reviewLoan(value, BASIC_LOAN_CALCULATION_MODEL);
    assert.equal(preview?.status, 'confirmation-required');
    assert.equal(await editor.confirmLoan(preview, true), true);
  } else assert.equal(await editor.save(value), true);
  return editor;
}

for (const group of ['cash', 'bank', 'credit-card', 'wallet', 'loan', 'investment'] as const) {
  for (const time of ['repeated', 'backward'] as const) {
    test('M09 V10 ' + group + ' fresh ' + time + '-clock collision is not Saved; inspect only and preserve original receipt', async () => fixture(async path => {
      const journal = owner(path), originals: SharedV10CreateCommand[] = [];
      const first = createSharedV10AccountRuntime({ ...journal, stage: async command => {
        originals.push(command); return journal.stage(command);
      } }, clock);
      try {
        assert.equal(await first.initialize(), true);
        const value = collisionForm(group);
        const initial = await submitFresh(first, group, value);
        assert.equal(first.getSnapshot().editor?.status, 'saved');
        assert.equal(initial.release(), true);
        const before = first.getSnapshot().rows, prior = counts(path);
        assert.ok(before); assert.equal(before.length, 1);
        assert.equal(first.close(), true); await journal.close();

        let now = time === 'backward' ? new Date(clock().getTime() + 60000) : clock();
        let stages = 0, commits = 0, acks = 0;
        const attempted: SharedV10CreateCommand[] = [];
        const next = createSharedV10AccountRuntime({ ...journal,
          stage: async command => { stages++; attempted.push(command); return journal.stage(command); },
          commit: async command => { commits++; return journal.commit(command); },
          acknowledge: async command => { acks++; return journal.acknowledge(command); },
        }, () => new Date(now));
        assert.equal(await next.initialize(), true);
        now = clock();
        const editor = await submitFresh(next, group, value);
        const failed = next.getSnapshot();
        assert.equal(failed.status, 'recovering');
        assert.equal(failed.editor?.status, 'recovery-required');
        assert.equal(failed.editor?.accountId, undefined);
        assert.deepEqual(failed.recovery, { status: 'unknown' });
        assert.deepEqual(attempted, originals);
        assert.deepEqual([stages, commits, acks], [1, 0, 0]);
        assert.deepEqual(counts(path), prior);
        assert.equal(await editor.save(value), false);
        assert.equal(await editor.retryRefresh(), false);
        assert.equal(editor.release(), false);
        assert.equal(editor.detach(), true);
        const observation = next.getSnapshot().recovery; assert.ok(observation);
        assert.equal(await next.recover('resume', observation), false);
        assert.equal(await next.recover('acknowledge', observation), false);
        assert.equal(await next.recover('inspect', observation), true);
        assert.equal(next.getSnapshot().status, 'ready');
        assert.deepEqual(next.getSnapshot().rows, before);
        assert.deepEqual(counts(path), prior);
        assert.deepEqual([stages, commits, acks], [1, 0, 0]);
        assert.equal(next.close(), true);
      } finally { await journal.close(); }
    }));
  }
}

test('M09 same Investment key with changed terms never generates a substitute command or alters the retained result', async () => fixture(async path => {
  const journal = owner(path), first = createSharedV10AccountRuntime(journal, clock);
  try {
    await first.initialize(); await saveInvestment(first);
    const before = first.getSnapshot().rows, prior = counts(path);
    assert.equal(first.close(), true); await journal.close();
    let stages = 0, commits = 0, acks = 0;
    const next = createSharedV10AccountRuntime({ ...journal,
      stage: async command => { stages++; return journal.stage(command); },
      commit: async command => { commits++; return journal.commit(command); },
      acknowledge: async command => { acks++; return journal.acknowledge(command); },
    }, clock);
    await next.initialize();
    const editor = await submitFresh(next, 'investment', form(investmentSession('2000.25')));
    assert.equal(next.getSnapshot().editor?.status, 'recovery-required');
    assert.equal(next.getSnapshot().editor?.accountId, undefined);
    assert.equal(editor.detach(), true);
    const observation = next.getSnapshot().recovery; assert.ok(observation);
    assert.equal(await next.recover('inspect', observation), true);
    assert.deepEqual(next.getSnapshot().rows, before);
    assert.deepEqual(counts(path), prior); assert.deepEqual([stages, commits, acks], [1, 0, 0]);
    assert.equal(next.close(), true);
  } finally { await journal.close(); }
}));

test('M09 repeated-clock Bank unchanged metadata intent is not settled as a successful replay', async () => fixture(async path => {
  const journal = owner(path), commands: BankLifecycleCommand[] = [];
  let commits = 0, acks = 0;
  const repo = { ...journal, bankLifecycle: { ...journal.bankLifecycle,
    stage: async (command: BankLifecycleCommand) => { commands.push(command); return journal.bankLifecycle.stage(command); },
    commit: async (command: BankLifecycleCommand) => { commits++; return journal.bankLifecycle.commit(command); },
    acknowledge: async (command: BankLifecycleCommand) => { acks++; return journal.bankLifecycle.acknowledge(command); },
  } };
  const first = createSharedV10AccountRuntime(repo, clock);
  try {
    await first.initialize(); await save(first, form(setup('bank')));
    const view = first.getSnapshot(), row = view.rows?.[0]; assert.ok(row);
    const intent = { kind: 'bank.rename' as const, accountId: row.account.id,
      expectedRevision: 0, name: row.account.name };
    assert.equal(await first.manageBankMetadata(intent, view.revision), true);
    assert.deepEqual(first.getSnapshot().bankManagement, { status: 'settled', outcome: 'unchanged' });
    const before = first.getSnapshot().rows; assert.equal(first.close(), true); await journal.close();
    const second = createSharedV10AccountRuntime(repo, clock);
    assert.equal(await second.initialize(), true);
    assert.equal(await second.manageBankMetadata(intent, second.getSnapshot().revision), true);
    assert.deepEqual(commands, [commands[0], commands[0]]);
    assert.deepEqual([commits, acks], [1, 1]);
    assert.deepEqual(second.getSnapshot().bankManagement, { status: 'settled', outcome: 'uncertain' });
    assert.deepEqual(second.getSnapshot().bankRecovery, { status: 'unknown' });
    const observation = second.getSnapshot().bankRecovery; assert.ok(observation);
    assert.equal(await second.recoverBank('resume', observation), false);
    assert.equal(await second.recoverBank('inspect', observation), true);
    assert.equal(second.getSnapshot().status, 'ready');
    assert.deepEqual(second.getSnapshot().rows, before);
    assert.equal(second.close(), true); await journal.close();
    const db = new DatabaseSync(path);
    try {
      assert.equal(Number(db.prepare('SELECT COUNT(*) AS n FROM bank_lifecycle_operations').get()?.n), 1);
      assert.equal(Number(db.prepare('SELECT COUNT(*) AS n FROM pending_bank_lifecycle').get()?.n), 0);
    } finally { db.close(); }
  } finally { await journal.close(); }
}));

test('C8c1 integrated composition saves and reads all six groups through the same runtime and connection', async () => fixture(async path => {
  let opens = 0, active = 0;
  const open = async () => {
    assert.equal(active, 0); const raw = driver(path); opens++; active++;
    return { ...raw, async close() { await raw.close(); active--; } };
  };
  const root = createIsolatedV10AccountComposition(open, clock);
  try {
    assert.equal(await root.initialize(), true);
    const initial = root.getSnapshot(); assert.equal(initial.status, 'runtime');
    const runtime = initial.runtime, opened = opens;
    const observed = () => {
      const view = root.getSnapshot(); assert.equal(view.status, 'runtime');
      assert.equal(view.runtime, runtime); assert.equal(view.value, runtime.getSnapshot()); return view.value;
    };
    for (const group of ['cash', 'bank', 'credit-card', 'wallet', 'loan', 'investment'] as const) {
      const value = collisionForm(group), editor = runtime.attachEditor(() => value); assert.ok(editor);
      assert.equal(await root.close(), false);
      assert.equal(runtime.attachEditor(() => value), null);
      if (group === 'loan') {
        const preview = editor.reviewLoan(value, BASIC_LOAN_CALCULATION_MODEL); assert.equal(preview?.status, 'confirmation-required');
        assert.equal(await editor.confirmLoan(preview, true), true);
      } else if (group === 'investment') {
        const preview = editor.reviewInvestment(value, model); assert.equal(preview?.status, 'confirmation-required');
        assert.equal(await editor.confirmInvestment(preview, true), true);
      } else assert.equal(await editor.save(value), true);
      assert.equal(observed().editor?.status, 'saved');
      assert.equal(editor.release(), true);
      assert.equal(observed().status, 'ready');
      assert.equal(opens, opened); assert.equal(active, 1);
    }
    const view = observed(), rows = view.rows; assert.ok(rows);
    assert.deepEqual(rows.map(row => row.account.type).sort(), ['bank','cash','credit-card','investment','loan','wallet']);
    for (const row of rows) assert.ok(await runtime.readHistory(row.account.id, view.revision));
    assert.ok(runtime.getOverview(prefs));
    const bank = rows.find(row => row.account.type === 'bank'); assert.ok(bank);
    assert.equal(await runtime.manageBankMetadata({ kind: 'bank.rename', accountId: bank.account.id,
      expectedRevision: 0, name: 'Integrated Bank' }, view.revision), true);
    const changed = observed();
    assert.equal(changed.rows?.find(row => row.account.id === bank.account.id)?.account.name, 'Integrated Bank');
    assert.equal(await runtime.readHistory(bank.account.id, view.revision), null);
    assert.equal(opens, opened);
    assert.deepEqual(counts(path), [6,6,6,6,1,0,0]);
    assert.equal(await root.close(), true); assert.equal(active, 0);
    assert.equal(runtime.attachEditor(() => form()), null);
    assert.equal(await runtime.refresh(), false); assert.equal(opens, opened);
    const restarted = createIsolatedV10AccountComposition(open, clock);
    assert.equal(await restarted.initialize(), true);
    const reopened = restarted.getSnapshot(); assert.equal(reopened.status, 'runtime');
    assert.deepEqual(reopened.value.rows, changed.rows);
    assert.equal(await restarted.close(), true); assert.equal(active, 0);
  } finally { await root.close(); }
}));

test('C8c3c integrated Add entry saves all six groups through the exact same composition runtime', async () => fixture(async path => {
  const root = createIsolatedV10AccountComposition(async () => driver(path), clock);
  const adapter = createIntegratedAccountScreenAdapter(root);
  assert.equal(await root.initialize(), true);
  try {
    const first = adapter.getSnapshot(); assert.equal(first.status, 'runtime');
    const runtime = first.runtime;
    for (const session of [setup('cash', '0'), setup('bank', '-25.67'), setup('credit-card'),
      setup('wallet', '25.67', 'USD'), loanSession(), investmentSession()]) {
      const shown = adapter.getSnapshot(), entry = adapter.captureEntry(shown, { kind: 'add' }, () => true);
      assert.ok(entry);
      const binding = bindIntegratedAddAccount(adapter, entry); assert.ok(binding);
      assert.equal(binding.runtime, runtime);
      const value = form(session);
      const editor = binding.attachEditor(() => value); assert.ok(editor);
      assert.equal(binding.isCurrent(), true);
      assert.equal(binding.attachEditor(() => value), null);
      assert.equal(bindIntegratedAddAccount(adapter, entry), null);
      if (value.kind === 'loan') {
        assert.equal(await editor.save(value), false);
        const review = createLoanConfirmationInteraction(editor, value, () => value, binding.isCurrent);
        assert.ok(review);
        const modelState = review.getSnapshot(); assert.ok(modelState);
        assert.equal(review.chooseModel(modelState), true);
        const decision = review.getSnapshot(); assert.equal(decision?.phase, 'review');
        assert.equal(await review.confirm(decision), true);
        assert.equal(await review.confirm(decision), false);
      } else if (value.kind === 'investment') {
        assert.equal(await editor.save(value), false);
        const review = createInvestmentConfirmationInteraction(editor, value, () => value, binding.isCurrent);
        assert.ok(review);
        const decision = review.getSnapshot(); assert.equal(decision?.phase, 'investment-review');
        assert.equal(await review.confirm(decision), true);
        assert.equal(await review.confirm(decision), false);
      } else assert.equal(await editor.save(value), true);
      assert.equal(runtime.getSnapshot().editor?.status, 'saved');
      assert.equal(binding.isCurrent(), true);
      assert.equal(editor.release(), true);
      assert.equal(binding.isCurrent(), false);
      assert.equal(binding.attachEditor(() => value), null);
      assert.equal(adapter.getRuntime(adapter.getSnapshot()), runtime);
    }
    const rows = runtime.getSnapshot().rows; assert.ok(rows);
    assert.deepEqual(rows.map(row => row.account.type).sort(), ['bank', 'cash', 'credit-card', 'investment', 'loan', 'wallet']);
    assert.equal(rows.find(row => row.account.type === 'cash')?.balance.minorUnits, 0);
    assert.equal(rows.find(row => row.account.type === 'bank')?.balance.minorUnits, -2567);
    assert.deepEqual(rows.find(row => row.account.type === 'wallet')?.balance, { currency: 'USD', minorUnits: 2567 });
    assert.equal(rows.find(row => row.account.type === 'loan')?.balance.minorUnits, -4926999);
    assert.ok(adapter.getOverview(adapter.getSnapshot(), prefs));
    assert.equal(counts(path)[0], 6);
    assert.equal(counts(path)[1], 5);
    assert.equal(counts(path)[2], 5);
    assert.equal(counts(path)[3], 6);
    assert.deepEqual(counts(path).slice(-2), [0, 0]);
  } finally { assert.equal(await root.close(), true); }
}));

test('C8c3c stale, wrong-target and competing Add tickets never claim a new editor', async () => fixture(async path => {
  const root = createIsolatedV10AccountComposition(async () => driver(path), clock);
  const adapter = createIntegratedAccountScreenAdapter(root);
  assert.equal(await root.initialize(), true);
  const value = form(setup('cash'));
  try {
    const shown = adapter.getSnapshot();
    const manage = adapter.captureEntry(shown, { kind: 'manage' }, () => true); assert.ok(manage);
    assert.equal(bindIntegratedAddAccount(adapter, manage), null);
    const ticket = adapter.captureEntry(shown, { kind: 'add' }, () => true); assert.ok(ticket);
    const first = bindIntegratedAddAccount(adapter, ticket); assert.ok(first);
    assert.equal(await first.runtime.refresh(), true);
    assert.equal(first.isCurrent(), false);
    assert.equal(first.attachEditor(() => value), null);
    assert.equal(bindIntegratedAddAccount(adapter, ticket), null);
    const fresh = adapter.captureEntry(adapter.getSnapshot(), { kind: 'add' }, () => true); assert.ok(fresh);
    const a = bindIntegratedAddAccount(adapter, fresh), b = bindIntegratedAddAccount(adapter, fresh);
    assert.ok(a); assert.ok(b);
    const lease = a.attachEditor(() => value); assert.ok(lease);
    assert.equal(b.isCurrent(), false); assert.equal(b.attachEditor(() => value), null);
    assert.equal(lease.release(), true);
    assert.equal(a.isCurrent(), true); assert.equal(b.isCurrent(), false);
    const again = a.attachEditor(() => value); assert.ok(again);
    assert.equal(again.detach(), true);
    assert.equal(a.isCurrent(), false); assert.equal(a.attachEditor(() => value), null);
    assert.equal(await again.save(value), false);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
  } finally { assert.equal(await root.close(), true); }
}));

test('C8c3c a declined or stale Investment review releases only its own unsaved lease', async () => fixture(async path => {
  const root = createIsolatedV10AccountComposition(async () => driver(path), clock);
  const adapter = createIntegratedAccountScreenAdapter(root);
  assert.equal(await root.initialize(), true);
  try {
    const ticket = adapter.captureEntry(adapter.getSnapshot(), { kind: 'add' }, () => true); assert.ok(ticket);
    const binding = bindIntegratedAddAccount(adapter, ticket); assert.ok(binding);
    const value = form();
    let live = value, focused = true;
    const first = binding.attachEditor(() => live); assert.ok(first);
    const review = createInvestmentConfirmationInteraction(first, value, () => live, () => focused && binding.isCurrent());
    assert.ok(review);
    const decision = review.getSnapshot(); assert.equal(decision?.phase, 'investment-review');
    focused = false; assert.equal(await review.confirm(decision), false);
    assert.equal(review.dismiss(decision), true);
    assert.equal(first.release(), true); assert.equal(binding.isCurrent(), true);
    focused = true;
    const next = binding.attachEditor(() => live); assert.ok(next);
    const current = createInvestmentConfirmationInteraction(next, value, () => live, () => focused && binding.isCurrent());
    assert.ok(current);
    const nextDecision = current.getSnapshot(); assert.equal(nextDecision?.phase, 'investment-review');
    live = form(investmentSession('1000.26'), 2);
    assert.equal(await current.confirm(nextDecision), false);
    assert.equal(current.dismiss(nextDecision), true);
    assert.equal(next.release(), true);
    assert.equal(binding.isCurrent(), true);
    assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 0, 0]);
    assert.equal(await binding.runtime.refresh(), true);
    assert.equal(binding.isCurrent(), false);
    assert.equal(binding.attachEditor(() => live), null);
  } finally { assert.equal(await root.close(), true); }
}));

test('C8c4 U01 U03 one scene host and adapter connect six-group Add, Overview, Detail and Manage on the same SQLite runtime', async () => fixture(async path => {
  const root = createIsolatedV10AccountComposition(async () => driver(path), clock);
  const adapter = createIntegratedAccountScreenAdapter(root);
  const coordinator = createIntegratedAccountCompositionNavigation(adapter), attached = coordinator.attach(); assert.ok(attached);
  const host = attached;
  assert.equal(coordinator.adapter, adapter); assert.equal(coordinator.attach(), null);
  assert.equal(await root.initialize(), true);
  let focused = true, taps = 0;
  const tap = () => { taps++; };
  const current = (kind: 'add' | 'detail' | 'manage') => {
    const scene = coordinator.getSnapshot();
    if (scene.kind === 'overview' || scene.kind !== kind) assert.fail('Unexpected scene ' + scene.kind);
    return scene;
  };
  function overview() {
    const scene = coordinator.getSnapshot(); assert.equal(scene.kind, 'overview');
    const shown = adapter.getSnapshot(), isFocused = () => focused && host.isCurrent(scene);
    return { scene, shown, isFocused, view: buildIntegratedAccountOverviewPresentation(adapter, shown, {
      preferences: prefs, isCurrencyCurrent: () => true, isFocused, gate: createSettingsNavigationGate(), tap,
      refreshing: false, onPullRefresh: () => {}, onEntry: entry => { assert.equal(host.enter(scene, entry, isFocused), true); },
    }) };
  }
  try {
    const first = adapter.getSnapshot(); assert.equal(first.status, 'runtime');
    const runtime = first.runtime;
    let home = overview();
    const foreign = createIntegratedAccountScreenAdapter(root);
    const foreignEntry = foreign.captureEntry(home.shown, { kind: 'add' }, home.isFocused); assert.ok(foreignEntry);
    assert.equal(host.enter(home.scene, foreignEntry, home.isFocused), false);
    const genuine = adapter.captureEntry(home.shown, { kind: 'add' }, home.isFocused); assert.ok(genuine);
    assert.equal(host.enter(home.scene, { ...genuine }, home.isFocused), false);
    focused = false; home.view.onAdd();
    assert.equal(coordinator.openManage(home.scene, home.shown, home.isFocused), false);
    focused = true;
    assert.equal(coordinator.openManage(home.scene, home.shown, home.isFocused), true);
    const manage = current('manage'), manageFocus = () => focused && host.isCurrent(manage);
    const management = bindIntegratedManageAccounts(adapter, manage.entry, manageFocus); assert.ok(management);
    const empty = management.list(adapter.getSnapshot()); assert.ok(empty);
    assert.deepEqual(management.readOnlyGroups(empty, prefs), []);
    const unsavedTicket = management.captureAdd(empty, manageFocus); assert.ok(unsavedTicket);
    assert.equal(host.enter(manage, unsavedTicket, manageFocus), true);
    const unsaved = current('add'), unsavedFocus = () => focused && host.isCurrent(unsaved);
    const discarded = bindIntegratedAddAccount(adapter, unsaved.entry, unsavedFocus); assert.ok(discarded);
    const unused = form(setup('cash'));
    assert.equal(host.exit(unsaved, unsaved.entry, unsavedFocus), true);
    const restored = current('manage');
    assert.notEqual(restored, manage); assert.notEqual(restored.entry, manage.entry);
    assert.equal(restored.entry.snapshot.runtime, runtime);
    assert.equal(management.captureAdd(empty, manageFocus), null);
    assert.equal(management.readOnlyGroups(empty, prefs), null);
    assert.equal(discarded.attachEditor(() => unused), null);
    assert.equal(host.enter(restored, unsavedTicket, () => true), false);
    assert.equal(host.exit(manage, manage.entry, () => true), false);
    assert.equal(host.exit(restored, restored.entry, () => true), true);
    const sessions = [setup('cash', '0'), setup('bank', '-25.67'), setup('credit-card'),
      setup('wallet', '25.67', 'USD'), loanSession(), investmentSession()];
    for (const session of sessions) {
      home = overview(); home.view.onAdd();
      const scene = current('add'), scope = () => focused && host.isCurrent(scene);
      assert.equal(scene.entry.snapshot.runtime, runtime);
      const binding = bindIntegratedAddAccount(adapter, scene.entry, scope); assert.ok(binding);
      assert.equal(home.isFocused(), false);
      home.view.onAdd(); assert.equal(coordinator.getSnapshot(), scene);
      const value = form(session), editor = binding.attachEditor(() => value); assert.ok(editor);
      assert.equal(binding.attachEditor(() => value), null);
      assert.equal(adapter.getOverview(adapter.getSnapshot(), prefs), null);
      let saved: Promise<boolean>;
      if (value.kind === 'loan') {
        assert.equal(await editor.save(value), false);
        const interaction = createLoanConfirmationInteraction(editor, value, () => value, binding.isCurrent); assert.ok(interaction);
        const model = interaction.getSnapshot(); assert.ok(model);
        assert.equal(interaction.chooseModel(model), true);
        const decision = interaction.getSnapshot(); assert.equal(decision?.phase, 'review');
        saved = interaction.confirm(decision);
      } else if (value.kind === 'investment') {
        assert.equal(await editor.save(value), false);
        const interaction = createInvestmentConfirmationInteraction(editor, value, () => value, binding.isCurrent); assert.ok(interaction);
        const decision = interaction.getSnapshot(); assert.equal(decision?.phase, 'investment-review');
        saved = interaction.confirm(decision);
      } else saved = editor.save(value);
      assert.equal(runtime.getSnapshot().busy, true);
      assert.equal(host.exit(scene, scene.entry, scope), false);
      assert.equal(await saved, true);
      assert.equal(runtime.getSnapshot().editor?.status, 'saved');
      assert.equal(host.exit(scene, scene.entry, scope), true);
      assert.equal(coordinator.getSnapshot().kind, 'overview');
      assert.equal(binding.isCurrent(), false);
      assert.equal(await editor.save(value), false);
      assert.equal(await editor.retryRefresh(), false);
      assert.equal(adapter.getOverview(adapter.getSnapshot(), prefs), null); // Cleanup has not released the lease.
      assert.equal(editor.release(), true);
      assert.ok(overview().view.overview);
      assert.equal(host.exit(scene, scene.entry, () => true), false);
    }
    home = overview(); const projected = home.view.overview; assert.ok(projected);
    assert.deepEqual(projected.groups.map(group => group.id), ['cash', 'bank', 'wallet', 'credit-card', 'loan', 'investment']);
    assert.deepEqual(projected.summaries.map(summary => summary.currency).sort(), ['INR', 'USD']);
    const rows = runtime.getSnapshot().rows; assert.ok(rows);
    const cash = rows.find(row => row.account.type === 'cash'); assert.ok(cash);
    const bank = rows.find(row => row.account.type === 'bank'); assert.ok(bank);
    for (const row of rows) {
      home = overview(); home.view.onOpenAccount(row.account.id);
      const scene = current('detail'), scope = () => focused && host.isCurrent(scene);
      assert.equal(scene.entry.snapshot.runtime, runtime);
      const binding = bindIntegratedAccountDetail(adapter, scene.entry, scope); assert.ok(binding);
      const ticket = binding.capture(adapter.getSnapshot(), scope); assert.ok(ticket);
      const verified = await binding.read(ticket, scope, scope); assert.ok(verified);
      const detail = binding.project(verified, prefs); assert.ok(detail);
      const zero = formatAccountAmount({ currency: row.account.currency, minorUnits: 0 }, prefs);
      assert.equal(detail.model.monthly.deposit, zero); assert.equal(detail.model.monthly.withdraw, zero);
      assert.equal(detail.model.monthly.total, zero);
      assert.equal(detail.model.accountId, row.account.id);
      assert.equal(detail.model.balance, formatAccountAmount(row.balance, prefs));
      assert.equal(host.exit(scene, scene.entry, scope), true);
      assert.equal(binding.project(verified, prefs), null);
      assert.equal(binding.dispatchMode(verified, { kind: 'add', name: 'Stale', modeKind: 'cheque' }, () => true, tap), null);
    }
    home = overview(); home.view.onOpenAccount(bank.account.id);
    const detailScene = current('detail'), detailFocus = () => focused && host.isCurrent(detailScene);
    const detail = bindIntegratedAccountDetail(adapter, detailScene.entry, detailFocus); assert.ok(detail);
    const ticket = detail.capture(adapter.getSnapshot(), detailFocus); assert.ok(ticket);
    const verified = await detail.read(ticket, detailFocus, detailFocus); assert.ok(verified);
    const before = counts(path), mode = detail.dispatchMode(verified, { kind: 'add', name: 'Synthetic Cheque', modeKind: 'cheque' }, detailFocus, tap);
    assert.ok(mode); assert.equal(host.exit(detailScene, detailScene.entry, detailFocus), false);
    assert.equal(await mode, true); assert.equal(host.exit(detailScene, detailScene.entry, detailFocus), true);
    assert.deepEqual(counts(path), before);
    home = overview(); assert.equal(coordinator.openManage(home.scene, home.shown, home.isFocused), true);
    const finalManage = current('manage'), finalFocus = () => focused && host.isCurrent(finalManage);
    const binding = bindIntegratedManageAccounts(adapter, finalManage.entry, finalFocus); assert.ok(binding);
    let list: IntegratedManagementList | null = binding.list(adapter.getSnapshot()); assert.ok(list);
    const readOnly: readonly ReadOnlyManagementGroup[] | null = binding.readOnlyGroups(list, prefs); assert.ok(readOnly);
    assert.deepEqual(readOnly.map(group => group.id), ['wallet', 'credit-card', 'loan', 'investment']);
    const verifiedOverview: AccountOverview | null = adapter.getOverview(list.snapshot, prefs); assert.ok(verifiedOverview);
    for (const group of readOnly) {
      const source: AccountOverview['groups'][number] | undefined = verifiedOverview.groups.find(item => item.id === group.id); assert.ok(source);
      assert.equal(group.label, source.label);
      assert.equal(group.rows.length, source.rows.length);
      for (const row of group.rows) {
        const shown: AccountOverview['groups'][number]['rows'][number] | undefined = source.rows.find(item => item.id === row.id); assert.ok(shown);
        assert.equal(row.name, shown.name);
        assert.equal(row.amount, group.id === 'credit-card' ? shown.creditColumns?.outstanding.amount ?? shown.amount
          : group.id === 'loan' ? shown.loanOutstanding?.amount ?? shown.amount : shown.amount);
        assert.equal(row.description, group.id === 'credit-card' ? 'Outstanding balance'
          : group.id === 'loan' ? 'Outstanding principal' : group.id === 'investment' ? 'Recorded position' : 'Balance');
        assert.equal(binding.capture(list, 'cash', row.id, finalFocus), null);
        assert.equal(binding.capture(list, 'bank', row.id, finalFocus), null);
        assert.deepEqual(Object.keys(row).sort(), ['amount', 'description', 'id', 'name']);
      }
    }
    const negative: IntegratedManagementTarget | null = binding.capture(list, 'bank', bank.account.id, finalFocus); assert.ok(negative);
    assert.equal(binding.intent(negative, 'archive', ''), null);
    for (const kind of ['rename', 'archive'] as const) {
      const target: IntegratedManagementTarget | null = binding.capture(list, 'cash', cash.account.id, finalFocus); assert.ok(target);
      const operation: Promise<boolean> | null = binding.dispatch(target, kind, 'Archived synthetic Cash', finalFocus, tap); assert.ok(operation);
      assert.equal(await operation, true);
      assert.equal(binding.readOnlyGroups(list, prefs), null);
      list = binding.list(adapter.getSnapshot()); assert.ok(list);
      assert.deepEqual(binding.readOnlyGroups(list, prefs), readOnly);
    }
    assert.equal(list.model.archived[0].account.id, cash.account.id);
    assert.equal(host.exit(finalManage, finalManage.entry, finalFocus), true);
    assert.equal(binding.readOnlyGroups(list, prefs), null);
    home = overview();
    assert.equal(home.view.overview?.groups.some(group => group.rows.some(row => row.id === cash.account.id)), false);
    assert.equal(adapter.getRuntime(adapter.getSnapshot()), runtime);
    assert.deepEqual(counts(path), [6, 5, 5, 6, 1, 0, 0]);
  } finally { host.release(); assert.equal(await root.close(), true); }
}));
