import { switchCurrency } from './account-currency-fixture';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createAccountSetupSession, reconcileAccountSetup, updateAccountSetup, type AccountSetupAction } from '../../src/features/accounts/account-setup-session';
import { CARD_MONTH_DAYS, formatCardMonthDay, isCardMonthDay, creditCardDraftMetrics, createCreditCardDraft } from '../../src/features/accounts/credit-card-draft';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['INR', 'EUR'] };

test('Credit Card has independent name, two monetary inputs and day-only defaults', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'credit-card' }, prefs);
  assert.deepEqual(state.drafts['credit-card'], {
    name: '', currency: 'USD', outstandingAmount: '', creditLimit: '', billingDay: 1, dueDay: 15,
  });
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'amount', group: 'wallet', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'name', group: 'credit-card', formRevision: state.formRevision, value: 'Everyday card' }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'outstandingAmount', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '50.20' }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '1200' }, prefs);
  assert.equal(state.drafts['credit-card']?.outstandingAmount, '50.20');
  assert.equal(state.drafts['credit-card']?.creditLimit, '1200');
  const superseded = { type: 'card.money', field: 'availableLimit', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '999' } as unknown as AccountSetupAction;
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
    name: 'Everyday card', currency: 'EUR', outstandingAmount: '', creditLimit: '', billingDay: 31, dueDay: 15,
  });
  state = updateAccountSetup(state, { type: 'card.money', field: 'outstandingAmount', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '17.10' }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '500' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'wallet' }, prefs);
  state = reconcileAccountSetup(state, { ...prefs, subCodes: ['INR'] });
  assert.deepEqual(state.drafts['credit-card'], {
    name: 'Everyday card', currency: 'USD', outstandingAmount: '', creditLimit: '', billingDay: 31, dueDay: 15,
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

test('Outstanding-first draft calculates exact available limit and utilization, including explicit zero and full limit', () => {
  for (const currency of ['INR','USD','EUR','GBP'] as const) {
    const draft = { ...createCreditCardDraft(currency), creditLimit: '50000', outstandingAmount: '7500' };
    assert.deepEqual(creditCardDraftMetrics(draft, false), {
      availableLimit: { currency, minorUnits: 4250000 }, utilizationBasisPoints: 1500,
    });
    assert.deepEqual(creditCardDraftMetrics({ ...draft, outstandingAmount: '0' }, false), {
      availableLimit: { currency, minorUnits: 5000000 }, utilizationBasisPoints: 0,
    });
    assert.deepEqual(creditCardDraftMetrics({ ...draft, outstandingAmount: '50000.00' }, false), {
      availableLimit: { currency, minorUnits: 0 }, utilizationBasisPoints: 10000,
    });
  }
});
test('Calculated Card values stay unavailable on blank, incomplete, overlimit, unsupported or rejected edits', () => {
  const draft = { ...createCreditCardDraft('INR'), creditLimit: '1000', outstandingAmount: '25.67' };
  for (const outstandingAmount of ['', '0.', '.5', '-1', '1000.01', '1.001', '10000000', ' 0']) {
    assert.equal(creditCardDraftMetrics({ ...draft, outstandingAmount }, false), null);
  }
  for (const creditLimit of ['', '0', '0.00', '-1', '1.001', '25.66', '10000000']) {
    assert.equal(creditCardDraftMetrics({ ...draft, creditLimit }, false), null);
  }
  assert.equal(creditCardDraftMetrics(draft, true), null);
  assert.equal(creditCardDraftMetrics({ ...draft, currency: 'JPY' as typeof draft.currency }, false), null);
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'credit-card' }, prefs);
  const origin = { currency: 'USD' as const, formRevision: state.formRevision, moneyRevision: state.moneyRevisions['credit-card'] };
  state = updateAccountSetup(state, { type: 'card.money', field: 'creditLimit', value: '1000', ...origin }, prefs);
  state = updateAccountSetup(state, { type: 'card.money', field: 'outstandingAmount', value: '50', ...origin }, prefs);
  const metrics = () => creditCardDraftMetrics(state.drafts['credit-card']!, !!state.moneyInputErrors['credit-card']?.length);
  assert.equal(metrics()?.availableLimit.minorUnits, 95000);
  state = updateAccountSetup(state, { type: 'card.money', field: 'outstandingAmount', value: '10000000', ...origin }, prefs);
  assert.equal(state.drafts['credit-card']?.outstandingAmount, '50');
  assert.equal(metrics(), null);
  state = updateAccountSetup(state, { type: 'card.money', field: 'outstandingAmount', value: '50', ...origin }, prefs);
  assert.equal(metrics()?.availableLimit.minorUnits, 95000);
  state = switchCurrency(state, 'credit-card', 'EUR', prefs);
  assert.equal(metrics(), null);
  assert.equal(state.drafts['credit-card']?.outstandingAmount, '');
  assert.equal(state.drafts['credit-card']?.creditLimit, '');
});
