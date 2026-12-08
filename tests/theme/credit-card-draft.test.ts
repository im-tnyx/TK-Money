import { switchCurrency } from './account-currency-fixture';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createAccountSetupSession, reconcileAccountSetup, updateAccountSetup, type AccountSetupAction } from '../../src/features/accounts/account-setup-session';
import { CARD_MONTH_DAYS, formatCardMonthDay, isCardMonthDay } from '../../src/features/accounts/credit-card-draft';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['INR', 'EUR'] };

test('Credit Card has independent name, two monetary inputs and day-only defaults', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'credit-card' }, prefs);
  assert.deepEqual(state.drafts['credit-card'], {
    name: '', currency: 'USD', availableLimit: '', creditLimit: '', billingDay: 1, dueDay: 15,
  });
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'amount', group: 'wallet', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'name', group: 'credit-card', formRevision: state.formRevision, value: 'Everyday card' }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'availableLimit', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '50.20' }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '1200' }, prefs);
  assert.equal(state.drafts['credit-card']?.availableLimit, '50.20');
  assert.equal(state.drafts['credit-card']?.creditLimit, '1200');
  const superseded = { type: 'card.money', field: 'outstanding', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '999' } as unknown as AccountSetupAction;
  assert.equal(updateAccountSetup(state, superseded, prefs), state);
  state = updateAccountSetup(state, { type: 'card.day.open', field: 'billingDay' }, prefs);
  state = updateAccountSetup(state, { type: 'card.day.select', key: state.cardDayPicker!.key, value: 31 }, prefs);
  const card = state.drafts['credit-card'];
  assert.equal(switchCurrency(state, 'credit-card', 'GBP', prefs), state);
  assert.equal(switchCurrency(state, 'credit-card', 'USD', prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'bank', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '27.50' }, prefs);
  const bank = state.drafts.bank;
  const modes = state.bankModes;
  assert.equal(updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'card.day.open', field: 'dueDay' }, prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'credit-card' }, prefs);
  assert.equal(state.drafts['credit-card'], card);
  state = switchCurrency(state, 'credit-card', 'EUR', prefs);
  assert.deepEqual(state.drafts['credit-card'], {
    name: 'Everyday card', currency: 'EUR', availableLimit: '', creditLimit: '', billingDay: 31, dueDay: 15,
  });
  state = updateAccountSetup(state, { type: 'card.money', field: 'availableLimit', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '17.10' }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '500' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'wallet' }, prefs);
  state = reconcileAccountSetup(state, { ...prefs, subCodes: ['INR'] });
  assert.deepEqual(state.drafts['credit-card'], {
    name: 'Everyday card', currency: 'USD', availableLimit: '', creditLimit: '', billingDay: 31, dueDay: 15,
  });
  assert.equal(state.drafts.bank, bank);
  assert.equal(state.bankModes, modes);
  assert.equal(reconcileAccountSetup(state, prefs), state);
  assert.equal(createAccountSetupSession().drafts['credit-card'], undefined);
});

test('Day picker accepts only integer days 01–31, guards stale keys and cancels without changes', () => {
  assert.equal(CARD_MONTH_DAYS.length, 31);
  assert.deepEqual(CARD_MONTH_DAYS.map(formatCardMonthDay).slice(0, 2), ['01', '02']);
  assert.equal(formatCardMonthDay(CARD_MONTH_DAYS.at(-1)!), '31');
  assert.equal(isCardMonthDay(31), true);
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'credit-card' }, prefs);
  state = updateAccountSetup(state, { type: 'card.day.open', field: 'billingDay' }, prefs);
  const first = state.cardDayPicker!.key;
  const card = state.drafts['credit-card'];
  for (const value of [0, 32, 1.5, NaN, Infinity]) {
    assert.equal(updateAccountSetup(state, { type: 'card.day.select', key: first, value }, prefs), state);
  }
  assert.equal(updateAccountSetup(state, { type: 'picker.open' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'group.select', group: 'bank' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'card.day.open', field: 'dueDay' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'card.day.select', key: first, value: 28 }, null), state);
  state = updateAccountSetup(state, { type: 'card.day.close', key: first }, null);
  assert.equal(state.cardDayPicker, null);
  assert.equal(state.drafts['credit-card'], card);
  state = updateAccountSetup(state, { type: 'card.day.open', field: 'dueDay' }, prefs);
  const second = state.cardDayPicker!.key;
  assert.notEqual(first, second);
  assert.equal(updateAccountSetup(state, { type: 'card.day.close', key: first }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'card.day.select', key: first, value: 29 }, prefs), state);
  state = updateAccountSetup(state, { type: 'card.day.select', key: second, value: 31 }, prefs);
  assert.equal(state.cardDayPicker, null);
  assert.equal(state.drafts['credit-card']?.billingDay, 1);
  assert.equal(state.drafts['credit-card']?.dueDay, 31);
  state = updateAccountSetup(state, { type: 'card.day.open', field: 'dueDay' }, prefs);
  const selected = state.drafts['credit-card'];
  state = updateAccountSetup(state, { type: 'card.day.select', key: state.cardDayPicker!.key, value: 31 }, prefs);
  assert.equal(state.cardDayPicker, null);
  assert.equal(state.drafts['credit-card'], selected);
});
