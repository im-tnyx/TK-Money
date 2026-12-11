import { switchCurrency } from './account-currency-fixture';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { accountEditorInteraction } from '../../src/features/accounts/account-entry-navigation';
import { ACCOUNT_GROUPS, accountCurrencies, createAccountSetupSession, reconcileAccountSetup, updateAccountSetup, type AccountSetupAction } from '../../src/features/accounts/account-setup-session';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes: ['USD', 'EUR'] };

test('initial picker opens, all six groups are enabled, unknown or stale selections do not alter session', () => {
  const initial = createAccountSetupSession();
  assert.equal(initial.pickerOpen, true);
  assert.equal(initial.group, null);
  assert.deepEqual(ACCOUNT_GROUPS.filter((group) => group.enabled).map((group) => group.id), ['cash', 'bank', 'credit-card', 'wallet', 'loan', 'investment']);
  assert.equal(ACCOUNT_GROUPS.length, 6);
  for (const group of ['given', 'unknown']) {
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
  state = updateAccountSetup(state, { type: 'name', group: 'cash', formRevision: state.formRevision, value: 'Cash draft' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', currency: 'INR', moneyRevision: 0, formRevision: state.formRevision, value: '123.45' }, prefs);
  const cash = state.drafts.cash;
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'amount', group: 'cash', currency: 'INR', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  assert.deepEqual(state.drafts.bank, { name: '', openingAmount: '', currency: 'INR' });
  state = updateAccountSetup(state, { type: 'name', group: 'bank', formRevision: state.formRevision, value: 'Bank draft' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'name', group: 'cash', formRevision: state.formRevision, value: 'stale' }, prefs), state);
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
  assert.deepEqual(accountCurrencies(prefs), ['INR', 'USD', 'EUR']);
  const mainOnly = defaultCurrencyPreferences();
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'cash' }, prefs);
  state = updateAccountSetup(state, { type: 'name', group: 'cash', formRevision: state.formRevision, value: 'Cash' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', currency: 'INR', moneyRevision: 0, formRevision: state.formRevision, value: '9.99' }, prefs);
  assert.equal(switchCurrency(state, 'cash', 'INR', prefs), state);
  state = switchCurrency(state, 'cash', 'USD', prefs);
  assert.deepEqual(state.drafts.cash, { name: 'Cash', openingAmount: '', currency: 'USD' });
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', currency: 'USD', moneyRevision: 1, formRevision: state.formRevision, value: '20' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'bank', currency: 'INR', moneyRevision: 0, formRevision: state.formRevision, value: '42' }, prefs);
  const bank = state.drafts.bank;
  const reconciled = reconcileAccountSetup(state, mainOnly);
  assert.deepEqual(reconciled.drafts.cash, { name: 'Cash', openingAmount: '', currency: 'INR' });
  assert.equal(reconciled.drafts.bank, bank);
  assert.equal(state.drafts.cash?.openingAmount, '20');
  assert.equal(reconcileAccountSetup(reconciled, prefs), reconciled);
  assert.equal(switchCurrency(reconciled, 'bank', 'USD', mainOnly), reconciled);
  assert.equal(updateAccountSetup(reconciled, { type: 'amount', group: 'bank', currency: 'INR', moneyRevision: 0, formRevision: reconciled.formRevision, value: 'stale' }, null), reconciled);
});

test('Bank mode state is isolated from Cash and modal actions, survives currency and group changes, and resets on editor exit', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'bank' }, prefs);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs);
  const key = state.bankModes.editor!.key;
  assert.equal(updateAccountSetup(state, { type: 'picker.open' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'name', group: 'bank', formRevision: state.formRevision, value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'name', key, value: '  Daily card  ' } }, prefs);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'apply', key } }, prefs);
  assert.deepEqual(state.bankModes.items, [{ id: 1, name: 'Daily card', kind: 'debitCard' }]);
  const modes = state.bankModes;
  state = switchCurrency(state, 'bank', 'USD', prefs);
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

test('Wallet is an independent opening-balance draft using the configured Main currency', () => {
  const settings: CurrencyPreferences = { ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['INR', 'EUR'] };
  let state = createAccountSetupSession();
  state = updateAccountSetup(state, { type: 'group.select', group: 'cash' }, settings);
  state = updateAccountSetup(state, { type: 'name', group: 'cash', formRevision: state.formRevision, value: 'Cash draft' }, settings);
  state = updateAccountSetup(state, { type: 'amount', group: 'cash', currency: 'USD', moneyRevision: 1, formRevision: state.formRevision, value: '12.50' }, settings);
  const cash = state.drafts.cash;
  state = updateAccountSetup(state, { type: 'picker.open' }, settings);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, settings);
  state = updateAccountSetup(state, { type: 'amount', group: 'bank', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '24.75' }, settings);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, settings);
  const key = state.bankModes.editor!.key;
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'name', key, value: 'Daily card' } }, settings);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'apply', key } }, settings);
  const bank = state.drafts.bank;
  const modes = state.bankModes;
  state = updateAccountSetup(state, { type: 'picker.open' }, settings);
  state = updateAccountSetup(state, { type: 'group.select', group: 'wallet' }, settings);
  assert.deepEqual(state.drafts.wallet, { name: '', openingAmount: '', currency: 'USD' });
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, settings), state);
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'remove', id: 1 } }, settings), state);
  assert.equal(updateAccountSetup(state, { type: 'name', group: 'bank', formRevision: state.formRevision, value: 'stale' }, settings), state);
  state = updateAccountSetup(state, { type: 'name', group: 'wallet', formRevision: state.formRevision, value: 'Travel wallet' }, settings);
  state = updateAccountSetup(state, { type: 'amount', group: 'wallet', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '39.90' }, settings);
  assert.equal(switchCurrency(state, 'wallet', 'GBP', settings), state);
  assert.equal(switchCurrency(state, 'wallet', 'USD', settings), state);
  state = switchCurrency(state, 'wallet', 'EUR', settings);
  assert.deepEqual(state.drafts.wallet, { name: 'Travel wallet', openingAmount: '', currency: 'EUR' });
  state = updateAccountSetup(state, { type: 'amount', group: 'wallet', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '10.20' }, settings);
  const wallet = state.drafts.wallet;
  state = updateAccountSetup(state, { type: 'picker.open' }, settings);
  state = updateAccountSetup(state, { type: 'group.select', group: 'cash' }, settings);
  assert.equal(state.drafts.wallet, wallet);
  const withoutEUR = { ...settings, subCodes: ['INR'] as const };
  state = reconcileAccountSetup(state, withoutEUR);
  assert.deepEqual(state.drafts.wallet, { name: 'Travel wallet', openingAmount: '', currency: 'USD' });
  assert.equal(state.drafts.cash, cash);
  assert.equal(state.drafts.bank, bank);
  assert.equal(state.bankModes, modes);
  assert.equal(reconcileAccountSetup(state, settings), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, settings);
  state = updateAccountSetup(state, { type: 'group.select', group: 'wallet' }, settings);
  assert.deepEqual(state.drafts.wallet, { name: 'Travel wallet', openingAmount: '', currency: 'USD' });
  assert.equal(createAccountSetupSession().drafts.wallet, undefined);
});

test('payment mode overflow menu is keyed, exclusive, and edits/removes only its selected draft row', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'bank' }, prefs);
  for (const name of ['Daily card', 'Backup card']) {
    state = updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs);
    const key = state.bankModes.editor!.key;
    state = updateAccountSetup(state, { type: 'mode', action: { type: 'name', key, value: name } }, prefs);
    state = updateAccountSetup(state, { type: 'mode', action: { type: 'apply', key } }, prefs);
  }
  const first = { type: 'mode.menu.open', id: 1, formRevision: state.formRevision, key: state.nextModeMenuKey } as const;
  assert.equal(updateAccountSetup(state, { ...first, id: 999 }, prefs), state);
  assert.equal(updateAccountSetup(state, { ...first, formRevision: -1 }, prefs), state);
  assert.equal(updateAccountSetup(state, first, null), state);
  state = updateAccountSetup(state, first, prefs);
  const firstKey = state.modeMenu!.key;
  assert.deepEqual(state.modeMenu, { key: firstKey, id: 1 });
  assert.equal(updateAccountSetup(state, { type: 'picker.open' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'remove', id: 2 } }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.action', key: firstKey + 1, intent: 'remove' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.action', key: firstKey, intent: 'remove' }, null), state);
  state = updateAccountSetup(state, { type: 'mode.menu.close', key: firstKey }, null);
  assert.equal(state.modeMenu, null);
  assert.equal(state.bankModes.items.length, 2);
  assert.equal(updateAccountSetup(state, first, prefs), state);
  const second = { type: 'mode.menu.open', id: 2, formRevision: state.formRevision, key: state.nextModeMenuKey } as const;
  state = updateAccountSetup(state, second, prefs);
  const secondKey = state.modeMenu!.key;
  assert.notEqual(firstKey, secondKey);
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.action', key: firstKey, intent: 'remove' }, prefs), state);
  state = updateAccountSetup(state, { type: 'mode.menu.action', key: secondKey, intent: 'edit' }, prefs);
  assert.equal(state.modeMenu, null);
  assert.equal(state.bankModes.editor?.id, 2);
  assert.equal(state.bankModes.editor?.name, 'Backup card');
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.open', id: 1, formRevision: state.formRevision, key: state.nextModeMenuKey }, prefs), state);
  state = updateAccountSetup(state, { type: 'mode', action: { type: 'cancel', key: state.bankModes.editor!.key } }, prefs);
  state = updateAccountSetup(state, { type: 'mode.menu.open', id: 1, formRevision: state.formRevision, key: state.nextModeMenuKey }, prefs);
  state = updateAccountSetup(state, { type: 'mode.menu.action', key: state.modeMenu!.key, intent: 'remove' }, prefs);
  assert.equal(state.modeMenu, null);
  assert.deepEqual(state.bankModes.items.map(item => item.id), [2]);
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.open', id: 1, formRevision: state.formRevision, key: state.nextModeMenuKey }, prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.open', id: 2, formRevision: state.formRevision, key: state.nextModeMenuKey }, prefs), state);
  state = updateAccountSetup(state, { type: 'group.select', group: 'cash' }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'mode.menu.open', id: 2, formRevision: state.formRevision, key: state.nextModeMenuKey }, prefs), state);
});

test('legacy third Sub remains saved but cannot be selected by any account group', () => {
  const legacy: CurrencyPreferences = { ...prefs, subCodes: ['USD', 'EUR', 'GBP'] };
  assert.deepEqual(accountCurrencies(legacy), ['INR', 'USD', 'EUR']);
  for (const { id } of ACCOUNT_GROUPS) {
    const state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: id, today: '2026-12-07' }, legacy);
    assert.equal(state.group, id);
    assert.ok(state.drafts[id]);
    assert.equal(switchCurrency(state, id, 'GBP', legacy), state);
  }
  assert.deepEqual(accountCurrencies({ ...legacy, subCodes: ['EUR', 'GBP'] }), ['INR', 'EUR', 'GBP']);
});

test('group picker reopens after selection, Done and interrupted Close across all six account groups', () => {
  let state = createAccountSetupSession();
  const groups = ['cash', 'bank', 'credit-card', 'wallet', 'loan', 'investment'] as const;
  for (const group of groups) {
    if (!state.pickerOpen) {
      assert.equal(accountEditorInteraction(state.pickerOpen, false, false).interactionBlocked, false);
      state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
    }
    assert.equal(state.pickerOpen, true);
    state = updateAccountSetup(state, { type: 'group.select', group, today: '2026-12-07' }, prefs);
    assert.equal(state.group, group);
    assert.equal(state.pickerOpen, false);
    const drafts = state.drafts;
    assert.equal(accountEditorInteraction(false, false, true).preventRemove, false);
    // An ignored exit restores the same session; no draft reset is required.
    assert.equal(accountEditorInteraction(false, false, false).interactionBlocked, false);
    state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
    assert.equal(state.pickerOpen, true);
    state = updateAccountSetup(state, { type: 'picker.close' }, prefs);
    assert.equal(state.pickerOpen, false);
    assert.equal(state.drafts, drafts);
  }
});

test('all six account drafts share the 30-character name admission', () => {
  for (const { id: group } of ACCOUNT_GROUPS) {
    let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group, today: '2026-12-08' }, prefs);
    assert.equal(state.group, group);
    const max = 'x'.repeat(30);
    state = updateAccountSetup(state, { type: 'name', group, formRevision: state.formRevision, value: max }, prefs);
    assert.equal(state.drafts[group]?.name, max);
    for (const value of [max + 'x', max + ' ', 'x\n']) {
      assert.equal(updateAccountSetup(state, { type: 'name', group, formRevision: state.formRevision, value }, prefs), state);
    }
    state = updateAccountSetup(state, { type: 'name', group, formRevision: state.formRevision, value: '' }, prefs);
    assert.equal(state.drafts[group]?.name, '');
  }
});

test('basic opening draft admits signed Bank only, rejects whole invalid paste and clears field error on correction or currency reset', () => {
  for (const group of ['cash', 'bank', 'wallet'] as const) {
    let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group }, prefs);
    const origin = { type: 'amount' as const, group, currency: 'INR' as const, moneyRevision: 0, formRevision: state.formRevision };
    const valid = group === 'bank' ? '-9999999.99' : '9999999.99';
    state = updateAccountSetup(state, { ...origin, value: valid }, prefs);
    assert.equal(state.drafts[group]?.openingAmount, valid);
    for (const value of ['10000000.00', '1.234', '1e3', '0,000', '00000000', '9'.repeat(100)]) {
      state = updateAccountSetup(state, { ...origin, value }, prefs);
      assert.equal(state.drafts[group]?.openingAmount, valid);
      assert.deepEqual(state.moneyInputErrors[group], ['openingAmount']);
    }
    if (group !== 'bank') {
      state = updateAccountSetup(state, { ...origin, value: '-1' }, prefs);
      assert.deepEqual(state.moneyInputErrors[group], ['openingAmount']);
    }
    assert.equal(updateAccountSetup(state, { ...origin, formRevision: -1, value: '1' }, prefs), state);
    state = updateAccountSetup(state, { ...origin, value: '12.34' }, prefs);
    assert.equal(state.drafts[group]?.openingAmount, '12.34');
    assert.equal(state.moneyInputErrors[group]?.length, 0);
    state = updateAccountSetup(state, { ...origin, value: '10000000' }, prefs);
    const changed = updateAccountSetup(state, { ...origin, type: 'currency', value: 'USD' }, prefs);
    assert.ok(changed.currencyChange);
    state = updateAccountSetup(changed, { type: 'currency.confirm', key: changed.currencyChange.key }, prefs);
    assert.equal(state.drafts[group]?.openingAmount, '');
    assert.equal(state.moneyInputErrors[group], undefined);
  }
});

test('every special-group monetary draft shares the same envelope without activating financial Save', () => {
  for (const group of ['credit-card', 'loan', 'investment'] as const) {
    let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group, today: '2026-12-08' }, prefs);
    if (group === 'loan') state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
    const origin = { currency: 'INR' as const, moneyRevision: 0, formRevision: state.formRevision };
    const fields = group === 'credit-card' ? ['outstandingAmount', 'creditLimit'] as const :
      group === 'loan' ? ['principal', 'emiAmount', 'fees'] as const : ['amount'] as const;
    for (const field of fields) {
      const action = (value: string): AccountSetupAction => {
        if (field === 'outstandingAmount' || field === 'creditLimit') return { type: 'card.money', field, ...origin, value };
        if (field === 'amount') return { type: 'investment.amount', ...origin, value };
        return { type: 'loan.money', field, ...origin, value };
      };
      state = updateAccountSetup(state, action('9999999.99'), prefs);
      const accepted = state.drafts[group];
      assert.equal((accepted as unknown as Record<string, unknown>)[field], '9999999.99');
      for (const value of ['-1', '10000000', '1.234']) {
        state = updateAccountSetup(state, action(value), prefs);
        assert.equal(state.drafts[group], accepted);
        assert.ok(state.moneyInputErrors[group]?.includes(field));
      }
      state = updateAccountSetup(state, action('0.01'), prefs);
      assert.equal(state.moneyInputErrors[group]?.length, 0);
      assert.equal((state.drafts[group] as unknown as Record<string, unknown>)[field], '0.01');
    }
  }
});

test('delayed Account Name events cannot overwrite a re-entered group draft', () => {
  for (const { id: group } of ACCOUNT_GROUPS) {
    let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group, today: '2026-12-08' }, prefs);
    const oldOrigin = { type: 'name' as const, group, formRevision: state.formRevision };
    state = updateAccountSetup(state, { ...oldOrigin, value: 'Retained name' }, prefs);
    const other = group === 'cash' ? 'bank' : 'cash';
    state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
    state = updateAccountSetup(state, { type: 'group.select', group: other }, prefs);
    assert.equal(updateAccountSetup(state, { ...oldOrigin, value: 'Delayed name' }, prefs), state);
    state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
    state = updateAccountSetup(state, { type: 'group.select', group, today: '2026-12-08' }, prefs);
    assert.notEqual(state.formRevision, oldOrigin.formRevision);
    assert.equal(state.drafts[group]?.name, 'Retained name');
    const liveOrigin = { ...oldOrigin, formRevision: state.formRevision };
    state = updateAccountSetup(state, { ...liveOrigin, value: 'Current name' }, prefs);
    assert.equal(state.drafts[group]?.name, 'Current name');
    assert.equal(updateAccountSetup(state, { ...oldOrigin, value: 'Delayed name' }, prefs), state);
    assert.equal(updateAccountSetup(state, { ...liveOrigin, value: 'x'.repeat(31) }, prefs), state);
    state = updateAccountSetup(state, { ...liveOrigin, value: '' }, prefs);
    assert.equal(state.drafts[group]?.name, '');
  }
});
