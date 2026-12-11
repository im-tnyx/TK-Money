import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount, type Account } from '../../src/domain/accounts/account';
import { planCreditCardOpening } from '../../src/domain/accounts/credit-card/create-command';
import { projectLedgerBalances } from '../../src/domain/ledger/balance';
import { projectCardOpeningHistory } from '../../src/domain/ledger/card-opening-history';
import { validateLedgerEvent, type LedgerEvent } from '../../src/domain/ledger/ledger-validation';
import type { PostingCurrency } from '../../src/domain/money/currency';

const effectiveDate = '2026-12-09';
const recordedAt = '2026-12-09T00:00:00.000Z';
function account(id: string, type: Account['type'], currency: PostingCurrency = 'INR') {
  return createAccount({ id, name: id, type, currency });
}
function event(id: string, kind: 'opening' | 'income' | 'expense' | 'transfer', entries: readonly [Account, number][]) {
  return validateLedgerEvent({ id, kind, effectiveDate, recordedAt, operationKey: id + ':key' },
    entries.map(([a, minorUnits], i) => ({ id: id + ':' + i, eventId: id, accountId: a.id,
      money: { currency: a.currency, minorUnits } })), entries.map(([a]) => a));
}
function card(id: string, debt = '25.34', currency: PostingCurrency = 'INR') {
  const plan = planCreditCardOpening({ kind: 'credit-card', name: id, accountId: id, currency,
    creditLimit: '1000', availableLimit: { amount: '990', observedAt: recordedAt, source: 'manual-confirmed' },
    confirmedOpeningDebt: debt, billingDay: 31, dueDay: 1, effectiveDate, operationKey: id + ':create',
    opening: debt === '0' ? null : { eventId: id + ':opening', entryId: id + ':entry', operationKey: id + ':opening-key', recordedAt } });
  return { account: plan.account, operationKey: plan.operationKey, opening: plan.opening };
}
function openingOnly(a: Account, magnitude: number) {
  return { account: a, operationKey: a.id + ':create', opening: event(a.id + ':open', 'opening', [[a, -magnitude]]) };
}
function withOpening(e: ReturnType<typeof card>): LedgerEvent {
  assert.ok(e.opening);
  return e.opening;
}

test('Mixed Cash Bank and Card projection keeps signed debt, currencies and basic flows separate', () => {
  const cash = account('cash', 'cash'), bank = account('bank', 'bank');
  const first = card('card-inr'), second = card('card-usd', '5', 'USD'), zero = card('zero', '0');
  const basic = [event('cash-open', 'opening', [[cash, 10000]]), event('bank-open', 'opening', [[bank, -500]]),
    event('income', 'income', [[cash, 1000]]), event('expense', 'expense', [[cash, -200]]),
    event('transfer', 'transfer', [[cash, -1000], [bank, 1000]])];
  const result = projectCardOpeningHistory([cash, bank, first.account, second.account, zero.account],
    [...basic, withOpening(first), withOpening(second)], [first, second, zero]);
  assert.deepEqual(result.accounts.map(item => item.balance.minorUnits), [9800, 500, -2534, -500, 0]);
  assert.deepEqual(result.currencies.map(item => [item.currency, item.balance.minorUnits, item.income.minorUnits, item.expense.minorUnits]),
    [['INR', 7766, 1000, 200], ['USD', -500, 0, 0]]);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.accounts) && Object.isFrozen(result.currencies));
});

test('Zero debt needs explicit matching evidence; no missing or inferred opening is accepted', () => {
  const zero = card('zero', '0'), nonzero = card('nonzero');
  assert.throws(() => projectCardOpeningHistory([zero.account], [], []));
  assert.throws(() => projectCardOpeningHistory([nonzero.account], [], [nonzero]));
  assert.throws(() => projectCardOpeningHistory([nonzero.account], [withOpening(nonzero)], [{ ...nonzero, opening: null }]));
  assert.equal(projectCardOpeningHistory([zero.account], [], [zero]).accounts[0].balance.minorUnits, 0);
});

test('Card evidence must match exact account, opening identity, amount and dates', () => {
  const a = card('a'), b = card('b'), original = withOpening(a);
  const badEvent = event('other', 'opening', [[a.account, -2534]]);
  for (const evidence of [{ ...a, account: b.account }, { ...a, account: { ...a.account, name: 'Other' } },
    { ...a, opening: badEvent }, { ...a, opening: { ...original, header: { ...original.header, effectiveDate: '2026-12-08' } } },
    { ...a, opening: { ...original, entries: [{ ...original.entries[0], money: { currency: 'INR', minorUnits: -1 } }] } },
    { ...a, extra: true }]) {
    assert.throws(() => projectCardOpeningHistory([a.account], [original], [evidence]));
  }
  assert.throws(() => projectCardOpeningHistory([a.account], [original], [a, a]));
  assert.throws(() => projectCardOpeningHistory([a.account], [original], [a, b]));
});

test('No card movement, positive opening, second opening or archived lifecycle is admitted', () => {
  const a = card('a'), cash = account('cash', 'cash'), original = withOpening(a);
  for (const unsupported of [event('charge', 'expense', [[a.account, -5]]), event('income', 'income', [[a.account, 5]]),
    event('payment', 'transfer', [[cash, -5], [a.account, 5]]), event('positive', 'opening', [[a.account, 1]]),
    event('second', 'opening', [[a.account, -5]])]) {
    assert.throws(() => projectCardOpeningHistory([a.account, cash], [original, unsupported], [a]));
  }
  assert.throws(() => projectCardOpeningHistory([{ ...a.account, status: 'archived' }], [original], [a]));
});

test('Global identities and operation keys collide across basic and card lanes', () => {
  const a = card('a'), cash = account('cash', 'cash'), original = withOpening(a), basic = event('basic', 'opening', [[cash, 1]]);
  assert.throws(() => projectCardOpeningHistory([a.account, a.account], [original], [a]));
  assert.throws(() => projectCardOpeningHistory([a.account, cash], [original, original], [a]));
  const sharedKey = { ...basic, header: { ...basic.header, operationKey: original.header.operationKey } };
  const sharedEntry = { ...basic, entries: [{ ...basic.entries[0], id: original.entries[0].id }] };
  assert.throws(() => projectCardOpeningHistory([a.account, cash], [original, sharedKey], [a]));
  assert.throws(() => projectCardOpeningHistory([a.account, cash], [original, sharedEntry], [a]));
  assert.throws(() => projectCardOpeningHistory([a.account, cash], [original, basic], [{ ...a, operationKey: basic.header.operationKey }]));
  const b = card('b', '0');
  assert.throws(() => projectCardOpeningHistory([a.account, b.account], [original], [a, { ...b, operationKey: a.operationKey }]));
});

test('Unlinked, wrong-currency, unsupported type and invalid basic history fail closed', () => {
  const a = card('a'), cash = account('cash', 'cash'), original = withOpening(a);
  const wrongCurrency = { ...original, entries: [{ ...original.entries[0], money: { currency: 'USD', minorUnits: -2534 } }] };
  assert.throws(() => projectCardOpeningHistory([a.account], [wrongCurrency], [a]));
  assert.throws(() => projectCardOpeningHistory([], [original], []));
  assert.throws(() => projectCardOpeningHistory([account('loan', 'loan')], [], []));
  assert.throws(() => projectCardOpeningHistory([a.account, cash], [original, event('negative-cash', 'opening', [[cash, -1]])], [a]));
});

test('Card subtotal and combined net overflow reject; exact historical magnitude is not a new cap', () => {
  const a = openingOnly(account('a', 'credit-card'), Number.MAX_SAFE_INTEGER);
  const b = openingOnly(account('b', 'credit-card'), 1);
  const bank = account('bank', 'bank'), cash = account('cash', 'cash');
  assert.equal(projectCardOpeningHistory([a.account], [a.opening], [a]).accounts[0].balance.minorUnits, Number.MIN_SAFE_INTEGER);
  assert.throws(() => projectCardOpeningHistory([a.account, b.account, cash],
    [a.opening, b.opening, event('cash', 'opening', [[cash, Number.MAX_SAFE_INTEGER]])], [a, b]), /overflow/);
  assert.throws(() => projectCardOpeningHistory([a.account, bank], [a.opening, event('bank', 'opening', [[bank, -1]])], [a]), /overflow/);
});

test('Basic-only projections are unchanged, including empty history; legacy entry point still rejects cards', () => {
  const cash = account('cash', 'cash'), wallet = account('wallet', 'wallet');
  const events = [event('cash', 'opening', [[cash, 100]]), event('transfer', 'transfer', [[cash, -20], [wallet, 20]])];
  assert.deepEqual(projectCardOpeningHistory([cash, wallet], events, []), projectLedgerBalances([cash, wallet], events));
  assert.deepEqual(projectCardOpeningHistory([], [], []), projectLedgerBalances([], []));
  const a = card('a');
  assert.throws(() => projectLedgerBalances([a.account], [withOpening(a)]), /Special account policy/);
});
