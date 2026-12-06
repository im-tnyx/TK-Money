import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { ACCOUNT_GROUPS, accountCurrencies, createAccountSetupSession, reconcileAccountSetup, updateAccountSetup } from '../../src/features/accounts/account-setup-session';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD', 'EUR', 'GBP'] };

test('initial picker opens, only Cash and Bank are enabled, unavailable or stale selections do not alter session', () => {
  const initial = createAccountSetupSession();
  assert.equal(initial.pickerOpen, true);
  assert.equal(initial.group, null);
  assert.deepEqual(ACCOUNT_GROUPS.filter((group) => group.enabled).map((group) => group.id), ['cash', 'bank']);
  assert.equal(ACCOUNT_GROUPS.length, 6);
  for (const group of ['credit-card', 'wallet', 'loan', 'investment', 'unknown']) {
    assert.equal(updateAccountSetup(initial, { type: 'group.select', group }, prefs), initial);
  }
  assert.equal(updateAccountSetup(initial, { type: 'group.select', group: 'cash' }, null), initial);
  const closed = updateAccountSetup(initial, { type: 'picker.close' }, prefs);
  assert.equal(closed.pickerOpen, false);
  assert.equal(updateAccountSetup(closed, { type: 'group.select', group: 'cash' }, prefs), closed);
});

test('Cash and Bank drafts are independent, modal dismissal preserves them, new editor starts fresh', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'cash' }, prefs);
  assert.deepEqual(state.drafts.cash, { name: '', openingAmount: '', currency: 'INR' });
  state = updateAccountSetup(state, { type: 'name', group: 'cash', value: 'Cash draft' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', value: '123.45' }, prefs);
  const cash = state.drafts.cash;
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'amount', group: 'cash', value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  assert.deepEqual(state.drafts.bank, { name: '', openingAmount: '', currency: 'INR' });
  state = updateAccountSetup(state, { type: 'name', group: 'bank', value: 'Bank draft' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'name', group: 'cash', value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.close' }, prefs);
  assert.equal(state.group, 'bank');
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'cash' }, prefs);
  assert.equal(state.drafts.cash, cash);
  assert.equal(state.drafts.bank?.name, 'Bank draft');
  assert.deepEqual(createAccountSetupSession().drafts, {});
});

test('currency selection and removal clear raw amounts but preserve names and unrelated drafts', () => {
  assert.deepEqual(accountCurrencies(prefs), ['INR', 'USD', 'EUR', 'GBP']);
  const mainOnly = defaultCurrencyPreferences();
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'cash' }, prefs);
  state = updateAccountSetup(state, { type: 'name', group: 'cash', value: 'Cash' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', value: '9.99' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'currency', group: 'cash', value: 'INR' }, prefs), state);
  state = updateAccountSetup(state, { type: 'currency', group: 'cash', value: 'USD' }, prefs);
  assert.deepEqual(state.drafts.cash, { name: 'Cash', openingAmount: '', currency: 'USD' });
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', value: '20' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'bank', value: '42' }, prefs);
  const bank = state.drafts.bank;
  const reconciled = reconcileAccountSetup(state, mainOnly);
  assert.deepEqual(reconciled.drafts.cash, { name: 'Cash', openingAmount: '', currency: 'INR' });
  assert.equal(reconciled.drafts.bank, bank);
  assert.equal(state.drafts.cash?.openingAmount, '20');
  assert.equal(reconcileAccountSetup(reconciled, prefs), reconciled);
  assert.equal(updateAccountSetup(reconciled, { type: 'currency', group: 'bank', value: 'USD' }, mainOnly), reconciled);
  assert.equal(updateAccountSetup(reconciled, { type: 'amount', group: 'bank', value: 'stale' }, null), reconciled);
});

test('Bank mode state is isolated from Cash and modal actions, survives currency and group changes, and resets on editor exit', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'bank' }, prefs);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs);
  const key = state.bankModes.editor!.key;
  assert.equal(updateAccountSetup(state, { type: 'picker.open' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'name', group: 'bank', value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'name', key, value: '  Daily card  ' } }, prefs);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'apply', key } }, prefs);
  assert.deepEqual(state.bankModes.items, [{ id: 1, name: 'Daily card', kind: 'debitCard' }]);
  const modes = state.bankModes;
  state = updateAccountSetup(state, { type: 'currency', group: 'bank', value: 'USD' }, prefs);
  state = reconcileAccountSetup(state, defaultCurrencyPreferences());
  assert.equal(state.bankModes, modes);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs), state);
  state = updateAccountSetup(state, { type: 'group.select', group: 'cash' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'remove', id: 1 } }, prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  assert.equal(state.bankModes, modes);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'open', id: 1 } }, prefs);
  const secondKey = state.bankModes.editor!.key;
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'cancel', key } }, prefs), state);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'cancel', key: secondKey } }, null);
  assert.deepEqual(state.bankModes.items, modes.items);
  assert.equal(state.bankModes.editor, null);
  assert.deepEqual(createAccountSetupSession().bankModes.items, []);
});
