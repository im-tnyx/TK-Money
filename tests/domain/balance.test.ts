import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { deriveAccountBalance, projectLedgerBalances } from '../../src/domain/ledger/balance';
import { validateBasicLedgerHistory } from '../../src/domain/ledger/history';

const a = createAccount({ id: 'a', name: 'Cash', type: 'cash', currency: 'INR' });
const b = createAccount({ id: 'b', name: 'Bank', type: 'bank', currency: 'INR' });
const usd = createAccount({ id: 'usd', name: 'Wallet', type: 'wallet', currency: 'USD' });
const inr = (units: number) => createMoney('INR', units);
const event = (id: string, kind: string, lines: readonly (readonly [string, number, string?])[]) => ({
  header: { id, kind, effectiveDate: '2026-12-07', recordedAt: '2026-12-06T22:30:00.000Z', operationKey: `op-${id}` },
  entries: lines.map(([accountId, amount, currency = 'INR'], index) => ({ id: `${id}-${index}`, eventId: id, accountId, money: createMoney(currency, amount) })),
});
const example = () => [event('o', 'opening', [['a', 1000000]]), event('i', 'income', [['a', 500000]]),
  event('e', 'expense', [['a', -200000]]), event('t', 'transfer', [['a', -300000], ['b', 300000]])];

test('opening income expense and transfer derive exact balances and exclude non-income/expense kinds', () => {
  const result = projectLedgerBalances([a, b], example());
  assert.deepEqual(result.accounts, [{ accountId: 'a', balance: inr(1000000) }, { accountId: 'b', balance: inr(300000) }]);
  assert.deepEqual(result.currencies, [{ currency: 'INR', balance: inr(1300000), income: inr(500000), expense: inr(200000) }]);
  assert.deepEqual(deriveAccountBalance('a', [a, b], example()), inr(1000000));
});

test('currency totals remain separate and empty known accounts yield zero', () => {
  const result = projectLedgerBalances([usd, a, b], [...example(), event('usd-i', 'income', [['usd', 125, 'USD']])]);
  assert.deepEqual(result.currencies.map((bucket) => [bucket.currency, bucket.balance.minorUnits]), [['INR', 1300000], ['USD', 125]]);
  assert.deepEqual(deriveAccountBalance('usd', [usd], []), createMoney('USD', 0));
  assert.deepEqual(projectLedgerBalances([], []), { accounts: [], currencies: [] });
  assert.deepEqual(projectLedgerBalances([a], []).currencies[0], { currency: 'INR', balance: inr(0), income: inr(0), expense: inr(0) });
  assert.throws(() => deriveAccountBalance('missing', [a], []), /Unknown account/);
});

test('archived basic account history is retained and negative arithmetic totals do not imply admission', () => {
  const archived = { ...a, status: 'archived' } as const;
  const result = projectLedgerBalances([archived], [event('e', 'expense', [['a', -100]])]);
  assert.deepEqual(result.accounts[0].balance, inr(-100));
  assert.deepEqual(result.currencies[0].expense, inr(100));
});

test('projections validate every supplied event even when deriving a different account', () => {
  for (const bad of [event('bad', 'income', [['missing', 1]]), event('bad', 'income', [['b', 1, 'USD']]),
    event('bad', 'transfer', [['b', -100]]), event('bad', 'income', [['b', -100]])]) {
    assert.throws(() => deriveAccountBalance('a', [a, b], [...example(), bad]));
  }
  assert.throws(() => projectLedgerBalances([a, a], []), /Duplicate account/);
  assert.throws(() => projectLedgerBalances([a], [{ ...event('x', 'income', [['a', 1]]), extra: true }]));
  assert.throws(() => projectLedgerBalances([a], Array(1)));
  assert.throws(() => projectLedgerBalances(Array(1), []));
});

test('duplicate event identity, entry identity, operation key and opening are rejected across history', () => {
  const first = event('first', 'opening', [['a', 100]]);
  const second = event('second', 'income', [['a', 10]]);
  assert.throws(() => projectLedgerBalances([a], [first, first]), /Duplicate event/);
  assert.throws(() => projectLedgerBalances([a], [first, { ...second, header: { ...second.header, operationKey: first.header.operationKey } }]), /Duplicate operation/);
  assert.throws(() => projectLedgerBalances([a], [first, { ...second, entries: [{ ...second.entries[0], id: first.entries[0].id }] }]), /Duplicate entry/);
  assert.throws(() => projectLedgerBalances([a], [first, event('other', 'opening', [['a', 1]])]), /Duplicate account opening/);
});

test('unapproved reversal adjustment negative opening and special-account histories fail closed', () => {
  const reversal = event('r', 'reversal', [['a', -1]]);
  assert.throws(() => projectLedgerBalances([a], [{ ...reversal, header: { ...reversal.header, originalEventId: 'original' } }]), /Reversal history/);
  assert.throws(() => projectLedgerBalances([a], [event('adj', 'adjustment', [['a', 1]])]));
  assert.throws(() => projectLedgerBalances([a], [event('o', 'opening', [['a', -1]])]), /Negative opening/);
  for (const type of ['credit-card', 'loan', 'investment']) {
    const special = createAccount({ id: 'special', name: 'Special', type, currency: 'INR' });
    assert.throws(() => projectLedgerBalances([special], []), /Special account/);
  }
});

test('exact sums are order independent across a prefix overflow but unsafe final totals fail', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const events = [event('o', 'opening', [['a', max]]), event('i', 'income', [['a', max]]), event('e', 'expense', [['a', -max]])];
  for (const order of [events, [...events].reverse(), [events[1], events[2], events[0]]]) {
    assert.deepEqual(projectLedgerBalances([a], order).accounts[0].balance, inr(max));
  }
  assert.throws(() => deriveAccountBalance('a', [a], [events[0], events[1]]), RangeError);
  assert.throws(() => deriveAccountBalance('a', [a], [event('e1', 'expense', [['a', -max]]), event('e2', 'expense', [['a', -1]])]), RangeError);
});

test('aggregate and flow totals are independently range checked', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const large = [event('a-o', 'opening', [['a', max]]), event('b-o', 'opening', [['b', 1]])];
  assert.deepEqual(deriveAccountBalance('a', [a, b], large), inr(max));
  assert.throws(() => projectLedgerBalances([a, b], large), RangeError);
  const netZero = [event('i1', 'income', [['a', max]]), event('i2', 'income', [['a', 1]]), event('e1', 'expense', [['a', -max]]), event('e2', 'expense', [['a', -1]])];
  assert.deepEqual(deriveAccountBalance('a', [a], netZero), inr(0));
  assert.throws(() => projectLedgerBalances([a], netZero), RangeError);
  assert.throws(() => projectLedgerBalances([a], [event('e1', 'expense', [['a', -max]]), event('e2', 'expense', [['a', -1]]), event('o', 'opening', [['a', max]])]), RangeError);
});

test('all supplied dates are included without inferred date admission or ordering policy', () => {
  const e = event('future', 'income', [['a', 10]]);
  e.header.effectiveDate = '9999-12-31';
  assert.deepEqual(deriveAccountBalance('a', [a], [e]), inr(10));
  e.header.effectiveDate = '0001-01-01';
  assert.deepEqual(deriveAccountBalance('a', [a], [e]), inr(10));
});

test('history and projection return frozen snapshots and never mutate input', () => {
  const events = example();
  const before = JSON.stringify(events);
  const history = validateBasicLedgerHistory([a, b], events);
  const result = projectLedgerBalances([a, b], events);
  assert.equal(JSON.stringify(events), before);
  for (const value of [history, history.accounts, history.events, history.events[0], history.events[0].header,
    history.events[0].entries, result, result.accounts, result.accounts[0], result.accounts[0].balance, result.currencies, result.currencies[0], result.currencies[0].expense]) assert.ok(Object.isFrozen(value));
  events[0].header.id = 'changed';
  assert.equal(history.events[0].header.id, 'o');
});
