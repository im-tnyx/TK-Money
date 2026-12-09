import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { loanFormContext, validateLoanForm } from '../../src/features/accounts/application/loan-form';
import { sharedV8FormContext, validateSharedV8Form } from '../../src/features/accounts/application/shared-v8-account-runtime';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const today = '2028-02-29';
function editMoney(state: AccountSetupSession, field: 'principal' | 'emiAmount' | 'fees', value: string) {
  const draft = state.drafts.loan; assert.ok(draft);
  return updateAccountSetup(state, { type: 'loan.money', field, value, currency: draft.currency,
    formRevision: state.formRevision, moneyRevision: state.moneyRevisions.loan }, prefs);
}
function setup() {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'loan', today }, prefs);
  state = updateAccountSetup(state, { type: 'name', group: 'loan', formRevision: state.formRevision, value: 'Example loan' }, prefs);
  return editMoney(state, 'principal', '9000.25');
}
const context = (state = setup(), revision = 1, ready = true) => loanFormContext(state, ['INR', 'USD'], revision, ready);

test('Existing Loan draft admits entered terms but is excluded from V8 Save', () => {
  const state = setup(), result = validateLoanForm(context(state)); assert.ok(result);
  assert.equal(result.kind, 'loan'); assert.equal(result.terms.principal.minorUnits, 900025);
  assert.equal(result.terms.firstEmiDate, today);
  assert.equal(result.terms.emiAmount, null);
  assert.equal(validateSharedV8Form(sharedV8FormContext(state, ['INR', 'USD'], 1, true)), null);
});

test('Collapsed More Details retains entered fees and rate; no conversion to outstanding', () => {
  let state = setup();
  state = editMoney(state, 'emiAmount', '120.25');
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  state = editMoney(state, 'fees', '10.01');
  state = updateAccountSetup(state, { type: 'loan.rate', value: '8.500' }, prefs);
  const expanded = validateLoanForm(context(state)); assert.ok(expanded);
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  const collapsed = validateLoanForm(context(state)); assert.ok(collapsed);
  assert.deepEqual(collapsed.terms, expanded.terms);
  assert.equal(collapsed.terms.principal.minorUnits, 900025);
  assert.equal(collapsed.terms.emiAmount?.minorUnits, 12025);
  assert.equal(collapsed.terms.fees?.minorUnits, 1001);
  assert.equal(collapsed.terms.interestRateText, '8.500');
  assert.notEqual(collapsed.origin, expanded.origin);
});

test('Raw origin invalidates stale revisions, currency preferences, equivalent text and date edits', () => {
  const original = context(), first = validateLoanForm(original); assert.ok(first && original.draft);
  for (const changed of [{ ...original, editRevision: 2 }, { ...original, formRevision: original.formRevision + 1 },
    { ...original, moneyRevision: original.moneyRevision + 1 }, { ...original, allowedCurrencies: ['INR'] },
    { ...original, draft: { ...original.draft, principal: '09000.25' } },
    { ...original, draft: { ...original.draft, firstEmiDate: '2028-03-01' } }]) {
    const next = validateLoanForm(changed); assert.ok(next); assert.notEqual(next.origin, first.origin);
  }
  assert.ok(Object.isFrozen(original.draft) && Object.isFrozen(original.allowedCurrencies) && Object.isFrozen(first.terms));
});

test('Rejected money edits, unfinished date/currency overlays and unavailable interaction block terms admission', () => {
  const state = setup(), rejected = editMoney(state, 'principal', '10000000');
  assert.equal(rejected.drafts.loan?.principal, '9000.25');
  assert.equal(validateLoanForm(context(rejected)), null);
  const corrected = editMoney(rejected, 'principal', '9000.25');
  assert.ok(validateLoanForm(context(corrected)));
  for (const blocked of [
    updateAccountSetup(state, { type: 'calendar.open', group: 'loan' }, prefs),
    updateAccountSetup(state, { type: 'picker.open' }, prefs),
    updateAccountSetup(state, { type: 'currency', group: 'loan', value: 'USD', currency: 'INR',
      formRevision: state.formRevision, moneyRevision: state.moneyRevisions.loan }, prefs),
  ]) assert.equal(validateLoanForm(context(blocked)), null);
  assert.equal(validateLoanForm(context(state, 1, false)), null);
});

test('Currency replacement clears monetary terms, preserves rate/date and rejects stale old-currency callback', () => {
  let state = setup();
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  state = editMoney(state, 'emiAmount', '100');
  state = editMoney(state, 'fees', '10');
  state = updateAccountSetup(state, { type: 'loan.rate', value: '8.5' }, prefs);
  const old = { currency: 'INR' as const, formRevision: state.formRevision, moneyRevision: state.moneyRevisions.loan };
  state = updateAccountSetup(state, { type: 'currency', group: 'loan', value: 'USD', ...old }, prefs);
  assert.ok(state.currencyChange);
  state = updateAccountSetup(state, { type: 'currency.confirm', key: state.currencyChange.key }, prefs);
  assert.equal(state.drafts.loan?.principal, '');
  assert.equal(state.drafts.loan?.emiAmount, '');
  assert.equal(state.drafts.loan?.fees, '');
  assert.equal(validateLoanForm(context(state)), null);
  state = updateAccountSetup(state, { type: 'loan.money', field: 'principal', value: '9000', ...old }, prefs);
  assert.equal(state.drafts.loan?.principal, '');
  state = editMoney(state, 'principal', '90.12');
  const result = validateLoanForm(context(state)); assert.ok(result);
  assert.deepEqual(result.terms.principal, { currency: 'USD', minorUnits: 9012 });
  assert.equal(result.terms.emiAmount, null);
  assert.equal(result.terms.fees, null);
  assert.equal(result.terms.interestRateText, '8.5');
  assert.equal(result.terms.firstEmiDate, today);
});

test('Loan form rejects foreign group, extra fields, unsupported currency and invalid revisions', () => {
  const original = context(); assert.ok(original.draft);
  for (const changed of [{ ...original, group: 'wallet' }, { ...original, allowedCurrencies: ['USD'] },
    { ...original, editRevision: -1 }, { ...original, moneyRevision: NaN },
    { ...original, draft: { ...original.draft, outstanding: '9000' } },
    { ...original, draft: { ...original.draft, interestRate: '8.' } }]) {
    assert.equal(validateLoanForm(changed), null);
  }
});
