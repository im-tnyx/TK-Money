import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, getAccountCurrencyCodes, getAvailableSubCurrencies } from '../../src/shared/currency/currency-preference';
import { createCurrencyController } from '../../src/shared/currency/currency-controller';
import { createAccountSetupSession, updateAccountSetup, reconcileAccountSetup, type AccountSetupAction, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';

const prefs = { ...defaultCurrencyPreferences(), subCodes: ['USD'] as const };
function cash(): AccountSetupSession {
  return updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'cash' }, prefs);
}
function money(state: AccountSetupSession, value: string): AccountSetupAction {
  return { type: 'amount', group: 'cash', currency: state.drafts.cash!.currency, moneyRevision: state.moneyRevisions.cash, formRevision: state.formRevision, value };
}
function usd(state: AccountSetupSession): AccountSetupAction {
  return { type: 'currency', group: 'cash', currency: state.drafts.cash!.currency, moneyRevision: state.moneyRevisions.cash, formRevision: state.formRevision, value: 'USD' };
}

test('nonempty reset is confirmed once; cancel preserves draft and invalidates previous callbacks', () => {
  let state = cash();
  const oldEdit = money(state, '100');
  const oldSelect = usd(state);
  state = updateAccountSetup(state, oldEdit, prefs);
  const pending = updateAccountSetup(state, oldSelect, prefs);
  const key = pending.currencyChange!.key;
  assert.equal(pending.drafts.cash!.openingAmount, '100');
  assert.equal(pending.drafts.cash!.currency, 'INR');
  assert.equal(updateAccountSetup(pending, money(pending, '999'), prefs), pending);
  assert.equal(updateAccountSetup(pending, { type: 'picker.open' }, prefs), pending);
  assert.equal(updateAccountSetup(pending, { type: 'currency.confirm', key: key + 1 }, prefs), pending);
  state = updateAccountSetup(pending, { type: 'currency.cancel', key }, prefs);
  assert.equal(state.drafts.cash!.openingAmount, '100');
  assert.equal(state.currencyChange, null);
  assert.equal(updateAccountSetup(state, oldEdit, prefs), state);
  assert.equal(updateAccountSetup(state, oldSelect, prefs), state);
  const next = updateAccountSetup(state, usd(state), prefs);
  assert.equal(updateAccountSetup(next, { type: 'currency.confirm', key }, prefs), next);
  const changed = updateAccountSetup(next, { type: 'currency.confirm', key: next.currencyChange!.key }, prefs);
  assert.equal(changed.currencyChange, null);
  assert.equal(changed.drafts.cash!.currency, 'USD');
  assert.equal(changed.drafts.cash!.openingAmount, '');
  assert.deepEqual(changed.currencyNotices.cash, { from: 'INR', to: 'USD' });
  assert.equal(updateAccountSetup(changed, oldSelect, prefs), changed);
});

test('empty reset is immediate; group re-entry rejects the old native form generation', () => {
  let state = cash();
  const oldEdit = money(state, '100');
  const oldSelection = usd(state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'cash' }, prefs);
  assert.equal(state.moneyRevisions.cash, 0);
  assert.equal(updateAccountSetup(state, oldEdit, prefs), state);
  assert.equal(updateAccountSetup(state, oldSelection, prefs), state);
  const changed = updateAccountSetup(state, usd(state), prefs);
  assert.equal(changed.currencyChange, null);
  assert.equal(changed.drafts.cash!.currency, 'USD');
});

test('preference removal invalidates pending confirmation and communicates forced nonempty reset', () => {
  const main = defaultCurrencyPreferences();
  const original = cash();
  const filled = updateAccountSetup(original, money(original, '100'), prefs);
  const pending = updateAccountSetup(filled, usd(filled), prefs);
  const invalidated = reconcileAccountSetup(pending, main);
  assert.equal(invalidated.currencyChange, null);
  assert.equal(invalidated.drafts.cash!.openingAmount, '100');
  assert.equal(updateAccountSetup(invalidated, { type: 'currency.confirm', key: pending.currencyChange!.key }, prefs), invalidated);
  let usdState = updateAccountSetup(original, usd(original), prefs);
  usdState = updateAccountSetup(usdState, money(usdState, '20'), prefs);
  const reset = reconcileAccountSetup(usdState, main);
  assert.equal(reset.drafts.cash!.currency, 'INR');
  assert.equal(reset.drafts.cash!.openingAmount, '');
  assert.deepEqual(reset.currencyNotices.cash, { from: 'USD', to: 'INR' });
});

test('adding display currencies keeps the populated account draft and selected unit unchanged, enforces the cap and rejects stale writes', async () => {
  let writes = 0;
  const controller = createCurrencyController({ read: async () => null, write: async () => { writes++; } });
  await controller.hydrate();
  const initial = controller.getSnapshot().preferences;
  assert.deepEqual(getAccountCurrencyCodes(initial), ['INR']);
  assert.ok(getAvailableSubCurrencies(initial).some(item => item.code === 'USD'));
  let draft = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'cash' }, initial);
  draft = updateAccountSetup(draft, { type: 'name', group: 'cash', value: 'Cash Test', formRevision: draft.formRevision }, initial);
  draft = updateAccountSetup(draft, money(draft, '100'), initial);
  assert.equal(draft.drafts.cash?.openingAmount, '100');
  assert.equal(draft.drafts.cash?.name, 'Cash Test');
  assert.equal(await controller.commit({ type: 'add', code: 'USD' }, initial), true);
  const first = controller.getSnapshot().preferences;
  assert.deepEqual(getAccountCurrencyCodes(first), ['INR', 'USD']);
  assert.equal(reconcileAccountSetup(draft, first), draft);
  assert.equal(await controller.commit({ type: 'add', code: 'EUR' }, initial), false);
  assert.equal(await controller.commit({ type: 'add', code: 'EUR' }, first), true);
  const second = controller.getSnapshot().preferences;
  assert.deepEqual(getAccountCurrencyCodes(second), ['INR', 'USD', 'EUR']);
  assert.deepEqual(getAvailableSubCurrencies(second), []);
  assert.equal(reconcileAccountSetup(draft, second), draft);
  assert.equal(writes, 2);
});
