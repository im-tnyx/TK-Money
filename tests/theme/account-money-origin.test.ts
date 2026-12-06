import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupAction, type AccountGroup } from '../../src/features/accounts/account-setup-session';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const today = '2028-01-31';
type MoneyEdit = Extract<AccountSetupAction, { type: 'amount' | 'card.money' | 'loan.money' | 'investment.amount' }>;
const edits: readonly { group: AccountGroup; actions: readonly MoneyEdit[] }[] = [
  { group: 'cash', actions: [{ type: 'amount', group: 'cash', currency: 'INR', value: '101' }] },
  { group: 'bank', actions: [{ type: 'amount', group: 'bank', currency: 'INR', value: '102' }] },
  { group: 'wallet', actions: [{ type: 'amount', group: 'wallet', currency: 'INR', value: '103' }] },
  { group: 'credit-card', actions: [
    { type: 'card.money', field: 'availableLimit', currency: 'INR', value: '104' },
    { type: 'card.money', field: 'creditLimit', currency: 'INR', value: '105' },
  ] },
  { group: 'loan', actions: [
    { type: 'loan.money', field: 'principal', currency: 'INR', value: '106' },
    { type: 'loan.money', field: 'emiAmount', currency: 'INR', value: '107' },
    { type: 'loan.money', field: 'fees', currency: 'INR', value: '108' },
  ] },
  { group: 'investment', actions: [{ type: 'investment.amount', currency: 'INR', value: '109' }] },
];

for (const { group, actions } of edits) {
  test(group + ': monetary edits cannot restore a previous currency amount after switch or removal', () => {
    let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group, today }, prefs);
    if (group === 'loan') state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
    for (const action of actions) {
      const next = updateAccountSetup(state, action, prefs);
      assert.notEqual(next, state, 'current INR edit should apply');
      state = next;
    }
    const cleared = updateAccountSetup(state, { type: 'currency', group, value: 'USD' }, prefs);
    assert.notEqual(cleared, state);
    for (const action of actions) {
      assert.equal(updateAccountSetup(cleared, action, prefs), cleared, 'previous INR edit must be ignored');
    }
    state = cleared;
    for (const action of actions) {
      const next = updateAccountSetup(state, { ...action, currency: 'USD' }, prefs);
      assert.notEqual(next, state, 'current USD edit should apply');
      state = next;
    }
    const mainOnly = defaultCurrencyPreferences();
    // Reconciliation happens before the edit guard, including when removal and the callback coincide.
    const reconciled = updateAccountSetup(state, { ...actions[0]!, currency: 'USD' }, mainOnly);
    assert.deepEqual(reconciled.drafts[group], updateAccountSetup(cleared, { type: 'currency', group, value: 'INR' }, prefs).drafts[group]);
    for (const action of actions) {
      assert.equal(updateAccountSetup(reconciled, { ...action, currency: 'USD' }, mainOnly), reconciled);
    }
    assert.notEqual(updateAccountSetup(reconciled, actions[0]!, mainOnly), reconciled, 'new INR edit should apply');
  });
}
