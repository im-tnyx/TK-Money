import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { investmentFormContext, validateInvestmentForm } from '../../src/features/accounts/application/investment-form';
import { sharedFormContext, validateSharedForm } from '../../src/features/accounts/application/shared-account-form';
import { sharedV8FormContext, validateSharedV8Form } from '../../src/features/accounts/application/shared-v8-account-runtime';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const today = '2028-02-29';
function editAmount(state: AccountSetupSession, value: string) {
  const draft = state.drafts.investment; assert.ok(draft);
  return updateAccountSetup(state, { type: 'investment.amount', value, currency: draft.currency,
    formRevision: state.formRevision, moneyRevision: state.moneyRevisions.investment }, prefs);
}
function setup() {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'investment', today }, prefs);
  state = updateAccountSetup(state, { type: 'name', group: 'investment', formRevision: state.formRevision, value: 'Example investment' }, prefs);
  return editAmount(state, '1234.50');
}
const context = (state = setup(), revision = 1, ready = true) => investmentFormContext(state, ['INR', 'USD'], revision, ready);

test('Existing Investment form admits typed entered facts but neither legacy nor V8 Save', () => {
  const state = setup(), result = validateInvestmentForm(context(state)); assert.ok(result);
  assert.equal(result.kind, 'investment');
  assert.deepEqual(result.terms, { name: 'Example investment', currency: 'INR', amount: { currency: 'INR', minorUnits: 123450 }, startDate: today, tenureMonths: null });
  assert.equal(validateSharedForm(sharedFormContext(state, ['INR', 'USD'], 1, true)), null);
  assert.equal(validateSharedV8Form(sharedV8FormContext(state, ['INR', 'USD'], 1, true)), null);
});

test('Investment input preserves raw origin across equal money and tenure values and each revision', () => {
  const state = updateAccountSetup(setup(), { type: 'investment.tenure', value: '1' }, prefs);
  const original = context(state), first = validateInvestmentForm(original); assert.ok(first && original.draft);
  for (const changed of [{ ...original, editRevision: 2 }, { ...original, formRevision: original.formRevision + 1 },
    { ...original, moneyRevision: original.moneyRevision + 1 }, { ...original, allowedCurrencies: ['INR'] },
    { ...original, draft: { ...original.draft, amount: '01234.50' } },
    { ...original, draft: { ...original.draft, tenure: '001' } },
    { ...original, draft: { ...original.draft, name: ' Example investment ' } }]) {
    const next = validateInvestmentForm(changed); assert.ok(next);
    assert.deepEqual(next.terms, first.terms);
    assert.notEqual(next.origin, first.origin);
  }
  const changedDate = validateInvestmentForm({ ...original, draft: { ...original.draft, startDate: '2028-03-01' } });
  assert.ok(changedDate); assert.notEqual(changedDate.origin, first.origin);
  assert.ok(Object.isFrozen(original.draft) && Object.isFrozen(original.allowedCurrencies) && Object.isFrozen(first.terms));
});

test('Rejected monetary edits retain the draft and prevent terms admission until corrected', () => {
  const state = setup();
  for (const amount of ['10000000', '1.001', '-1', '1e2']) {
    const rejected = editAmount(state, amount);
    assert.equal(rejected.drafts.investment?.amount, '1234.50');
    assert.equal(validateInvestmentForm(context(rejected)), null);
    const corrected = editAmount(rejected, '1234.50');
    assert.ok(validateInvestmentForm(context(corrected)));
  }
  assert.equal(validateInvestmentForm(context(editAmount(state, ''))), null);
  assert.equal(validateInvestmentForm(context(editAmount(state, '.'))), null);
  assert.equal(validateInvestmentForm(context(editAmount(state, '0')))?.terms.amount.minorUnits, 0);
});

test('Investment terms require live interaction and idle group, calendar and currency overlays', () => {
  const state = setup();
  const blocked = [
    updateAccountSetup(state, { type: 'calendar.open', group: 'investment' }, prefs),
    updateAccountSetup(state, { type: 'picker.open' }, prefs),
    updateAccountSetup(state, { type: 'currency', group: 'investment', value: 'USD', currency: 'INR',
      formRevision: state.formRevision, moneyRevision: state.moneyRevisions.investment }, prefs),
  ];
  for (const pending of blocked) assert.equal(validateInvestmentForm(context(pending)), null);
  assert.equal(validateInvestmentForm(context(state, 1, false)), null);
});

test('Confirmed currency replacement clears Investment amount, keeps date and tenure, and rejects stale currency callback', () => {
  let state = updateAccountSetup(setup(), { type: 'investment.tenure', value: '036' }, prefs);
  const old = { currency: 'INR' as const, formRevision: state.formRevision, moneyRevision: state.moneyRevisions.investment };
  state = updateAccountSetup(state, { type: 'currency', group: 'investment', value: 'USD', ...old }, prefs);
  assert.ok(state.currencyChange);
  state = updateAccountSetup(state, { type: 'currency.confirm', key: state.currencyChange.key }, prefs);
  assert.deepEqual(state.drafts.investment, { name: 'Example investment', currency: 'USD', amount: '', startDate: today, tenure: '036' });
  assert.equal(validateInvestmentForm(context(state)), null);
  state = updateAccountSetup(state, { type: 'investment.amount', value: '1000', ...old }, prefs);
  assert.equal(state.drafts.investment?.amount, '');
  state = editAmount(state, '12.34');
  const checked = validateInvestmentForm(context(state)); assert.ok(checked);
  assert.deepEqual(checked.terms.amount, { currency: 'USD', minorUnits: 1234 });
  assert.equal(checked.terms.tenureMonths, 36);
  assert.equal(checked.terms.startDate, today);
});

test('Investment form fails closed on foreign group, invalid revisions, unavailable currency and extra financial fields', () => {
  const original = context(); assert.ok(original.draft);
  for (const changed of [{ ...original, group: 'wallet' }, { ...original, allowedCurrencies: ['USD'] },
    { ...original, editRevision: -1 }, { ...original, formRevision: 0.1 }, { ...original, moneyRevision: NaN },
    { ...original, draft: { ...original.draft, balance: 0 } }, { ...original, draft: { ...original.draft, tenure: '1000' } },
    { ...original, draft: { ...original.draft, startDate: '2027-02-29' } }]) {
    assert.equal(validateInvestmentForm(changed), null);
  }
  const other = updateAccountSetup(updateAccountSetup(setup(), { type: 'picker.open' }, prefs), { type: 'group.select', group: 'wallet' }, prefs);
  assert.equal(context(other).draft, null);
  assert.equal(validateInvestmentForm(context(other)), null);
});
