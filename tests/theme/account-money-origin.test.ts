import { switchCurrency } from './account-currency-fixture';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createAccountSetupSession, reconcileAccountSetup, updateAccountSetup, type AccountSetupAction, type AccountGroup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD'] };
const today = '2028-01-31';
type MoneyEdit = Extract<AccountSetupAction, { type: 'amount' | 'card.money' | 'loan.money' | 'investment.amount' }>;
const edits: readonly { group: AccountGroup; actions: readonly MoneyEdit[] }[] = [
  { group: 'cash', actions: [{ type: 'amount', group: 'cash', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '101' }] },
  { group: 'bank', actions: [{ type: 'amount', group: 'bank', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '102' }] },
  { group: 'wallet', actions: [{ type: 'amount', group: 'wallet', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '103' }] },
  { group: 'credit-card', actions: [
    { type: 'card.money', field: 'outstandingAmount', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '104' },
    { type: 'card.money', field: 'creditLimit', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '105' },
  ] },
  { group: 'loan', actions: [
    { type: 'loan.money', field: 'principal', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '106' },
    { type: 'loan.money', field: 'emiAmount', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '107' },
    { type: 'loan.money', field: 'fees', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '108' },
  ] },
  { group: 'investment', actions: [{ type: 'investment.amount', currency: 'INR', moneyRevision: 0, formRevision: 1, value: '109' }] },
];

const mainOnly = defaultCurrencyPreferences();

function amount(state: AccountSetupSession, action: MoneyEdit) {
  switch (action.type) {
    case 'amount': return state.drafts[action.group]?.openingAmount;
    case 'card.money': return state.drafts['credit-card']?.[action.field];
    case 'loan.money': return state.drafts.loan?.[action.field];
    case 'investment.amount': return state.drafts.investment?.amount;
  }
}

function fresh(state: AccountSetupSession, group: AccountGroup, action: MoneyEdit, value = action.value): MoneyEdit {
  return { ...action, currency: state.drafts[group]!.currency, moneyRevision: state.moneyRevisions[group], formRevision: state.formRevision, value };
}

function select(state: AccountSetupSession, group: AccountGroup, preferences = prefs) {
  state = updateAccountSetup(state, { type: 'picker.open' }, preferences);
  return updateAccountSetup(state, { type: 'group.select', group, today }, preferences);
}

function initial(group: AccountGroup) {
  let state = select(createAccountSetupSession(), group);
  if (group === 'loan') state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  return updateAccountSetup(state, { type: 'name', group, formRevision: state.formRevision, value: 'Retained draft' }, prefs);
}

function fill(state: AccountSetupSession, group: AccountGroup, actions: readonly MoneyEdit[], preferences = prefs) {
  const revision = state.moneyRevisions[group];
  for (const action of actions) {
    const edit = fresh(state, group, action);
    const next = updateAccountSetup(state, edit, preferences);
    assert.notEqual(next, state, 'current generation edit must apply');
    assert.equal(amount(next, edit), edit.value);
    assert.equal(next.moneyRevisions[group], revision, 'ordinary edits must not rotate origin');
    state = next;
  }
  return state;
}

for (const { group, actions } of edits) {
  test(group + ': INR to USD to INR rejects old same-code and wrong-unit money events', () => {
    const start = initial(group);
    const oldInr = actions.map(action => fresh(start, group, action));
    let state = fill(start, group, actions);
    assert.equal(state.moneyRevisions[group], 0);
    assert.equal(switchCurrency(state, group, 'INR', prefs), state);
    assert.equal(switchCurrency(state, group, 'GBP', prefs), state);
    const usd = switchCurrency(state, group, 'USD', prefs);
    assert.equal(usd.moneyRevisions[group], 1);
    assert.equal(usd.drafts[group]?.name, 'Retained draft');
    for (const action of oldInr) {
      assert.equal(amount(usd, action), '');
      assert.equal(updateAccountSetup(usd, action, prefs), usd);
      assert.equal(updateAccountSetup(usd, { ...action, moneyRevision: 1 }, prefs), usd, 'right revision but wrong currency');
    }
    state = fill(usd, group, actions);
    const oldUsd = actions.map(action => fresh(state, group, action));
    const returned = switchCurrency(state, group, 'INR', prefs);
    assert.equal(returned.moneyRevisions[group], 2);
    for (const action of [...oldInr, ...oldUsd]) {
      assert.equal(amount(returned, action), '');
      assert.equal(updateAccountSetup(returned, action, prefs), returned, 'old origin must not restore text after round trip');
    }
    for (const action of actions) {
      const current = fresh(returned, group, action);
      const { moneyRevision: omitted, ...missingOrigin } = current;
      assert.equal(omitted, 2);
      assert.equal(updateAccountSetup(returned, missingOrigin as AccountSetupAction, prefs), returned);
      for (const moneyRevision of [-1, 0, 1, 3, 1.5, NaN, Infinity]) {
        assert.equal(updateAccountSetup(returned, { ...current, moneyRevision }, prefs), returned);
      }
    }
    state = fill(returned, group, actions);
    assert.equal(state.moneyRevisions[group], 2);
    const freshEdit = fresh(state, group, actions[0]!, '999');
    const pickerOpen = updateAccountSetup(state, { type: 'picker.open' }, prefs);
    assert.equal(updateAccountSetup(pickerOpen, freshEdit, prefs), pickerOpen, 'modal admission still applies');
    assert.equal(updateAccountSetup(state, freshEdit, null), state, 'no preferences fails closed');
  });

  test(group + ': observed removal reconciles before admission; inactive revision survives re-addition', () => {
    const inr = fill(initial(group), group, actions);
    const usd = fill(switchCurrency(inr, group, 'USD', prefs), group, actions);
    const oldUsd = actions.map(action => fresh(usd, group, action, 'stale USD'));
    // Exercise a removal occurring on the very same reducer call as a delayed native edit.
    for (const action of oldUsd) {
      const result = updateAccountSetup(usd, action, mainOnly);
      assert.equal(result.moneyRevisions[group], 2);
      assert.equal(result.drafts[group]?.currency, 'INR');
      for (const field of actions) assert.equal(amount(result, field), '');
      for (const oldInr of actions) assert.equal(updateAccountSetup(result, oldInr, mainOnly), result);
      assert.equal(result.drafts[group]?.name, 'Retained draft');
    }
    const other: AccountGroup = group === 'cash' ? 'wallet' : 'cash';
    const inactive = select(usd, other);
    const otherDraft = inactive.drafts[other];
    const reconciled = reconcileAccountSetup(inactive, mainOnly);
    assert.equal(reconciled.moneyRevisions[group], 2);
    assert.equal(reconciled.moneyRevisions[other], inactive.moneyRevisions[other]);
    assert.equal(reconciled.drafts[other], otherDraft);
    assert.equal(reconciled.group, other);
    for (const action of actions) assert.equal(amount(reconciled, action), '');
    assert.equal(reconcileAccountSetup(reconciled, mainOnly), reconciled);
    assert.equal(reconcileAccountSetup(reconciled, prefs), reconciled, 're-addition never restores a draft');
    const reentered = select(reconciled, group);
    assert.equal(reentered.moneyRevisions[group], 2);
    for (const action of actions) assert.equal(updateAccountSetup(reentered, action, prefs), reentered);
    const reselectedUsd = switchCurrency(reentered, group, 'USD', prefs);
    assert.equal(reselectedUsd.moneyRevisions[group], 3);
    for (const action of oldUsd) assert.equal(updateAccountSetup(reselectedUsd, action, prefs), reselectedUsd);
    const updated = fill(reselectedUsd, group, actions);
    assert.equal(updated.drafts[other], otherDraft);
    assert.equal(updated.moneyRevisions[other], inactive.moneyRevisions[other]);
    assert.equal(updated.moneyRevisions[group], 3);
  });
}

test('display-only preference changes and group navigation preserve revisions; fresh session resets them', () => {
  let state = select(createAccountSetupSession(), 'cash');
  state = switchCurrency(state, 'cash', 'USD', prefs);
  const revisions = state.moneyRevisions;
  const displayChange: CurrencyPreferences = { ...prefs, mainDisplay: { ...prefs.mainDisplay, position: 'end' } };
  assert.equal(reconcileAccountSetup(state, displayChange), state);
  state = select(select(state, 'bank', displayChange), 'cash', displayChange);
  assert.equal(state.moneyRevisions, revisions);
  assert.deepEqual(createAccountSetupSession().moneyRevisions, {
    cash: 0, bank: 0, 'credit-card': 0, wallet: 0, loan: 0, investment: 0,
  });
});
