import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { projectLedgerBalances } from '../../src/domain/ledger/balance';
import { planTransfer } from '../../src/domain/ledger/transfer';

const a = createAccount({ id: 'a', name: 'Cash', type: 'cash', currency: 'INR' });
const b = createAccount({ id: 'b', name: 'Bank', type: 'bank', currency: 'INR' });
const accounts = [a, b];
const money = (minorUnits: number) => createMoney('INR', minorUnits);
const event = (id: string, kind: string, accountId: string, amount: number, effectiveDate = '2026-12-06', currency = 'INR') => ({
  header: { id, kind, effectiveDate, recordedAt: '2026-12-07T01:00:00.000Z', operationKey: `key-${id}` },
  entries: [{ id: `entry-${id}`, eventId: id, accountId, money: createMoney(currency, amount) }],
});
const funded = () => [event('opening-a', 'opening', 'a', 100000), event('income-b', 'income', 'b', 20000), event('expense-a', 'expense', 'a', -10000)];
const request = (amount = 30000) => ({ sourceAccountId: 'a', destinationAccountId: 'b', amount: money(amount),
  eventId: 'transfer-1', sourceEntryId: 'transfer-debit', destinationEntryId: 'transfer-credit', operationKey: 'transfer-key',
  effectiveDate: '2026-12-07', recordedAt: '2026-12-07T02:00:00.000Z' });

test('transfer builds two exact opposite entries and before/after balances with no flow change', () => {
  const history = funded();
  const plan = planTransfer(request(), accounts, history);
  assert.deepEqual(plan.source, { accountId: 'a', before: money(90000), after: money(60000) });
  assert.deepEqual(plan.destination, { accountId: 'b', before: money(20000), after: money(50000) });
  assert.deepEqual(plan.event.header, { id: 'transfer-1', kind: 'transfer', operationKey: 'transfer-key',
    effectiveDate: '2026-12-07', recordedAt: '2026-12-07T02:00:00.000Z' });
  assert.deepEqual(plan.event.entries, [
    { id: 'transfer-debit', eventId: 'transfer-1', accountId: 'a', money: money(-30000) },
    { id: 'transfer-credit', eventId: 'transfer-1', accountId: 'b', money: money(30000) },
  ]);
  assert.deepEqual(projectLedgerBalances(accounts, [...history, plan.event]).currencies,
    projectLedgerBalances(accounts, history).currencies);
});

test('exactly funded transfer leaves zero; insufficient or empty source rejects', () => {
  assert.equal(planTransfer(request(90000), accounts, funded()).source.after.minorUnits, 0);
  assert.throws(() => planTransfer(request(90001), accounts, funded()), /Insufficient/);
  assert.throws(() => planTransfer(request(1), accounts, []), /Insufficient/);
  assert.throws(() => planTransfer(request(1), accounts, [event('expense', 'expense', 'a', -1)]), /Insufficient/);
});

test('all basic account types and supported same-currency codes can transfer', () => {
  for (const type of ['cash', 'bank', 'wallet']) for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const pair = [createAccount({ id: 'a', name: 'Source', type, currency }), createAccount({ id: 'b', name: 'Destination', type: 'wallet', currency })];
    const plan = planTransfer({ ...request(10), amount: createMoney(currency, 10) }, pair, [event('income', 'income', 'a', 20, '2026-12-06', currency)]);
    assert.deepEqual(plan.source.after, createMoney(currency, 10));
    assert.deepEqual(plan.destination.after, createMoney(currency, 10));
  }
});

test('same, missing, archived or special endpoints reject; archived unrelated history remains readable', () => {
  assert.throws(() => planTransfer({ ...request(), destinationAccountId: 'a' }, accounts, funded()), /distinct/);
  assert.throws(() => planTransfer({ ...request(), destinationAccountId: 'missing' }, accounts, funded()), /Unknown transfer/);
  for (const pair of [[{ ...a, status: 'archived' }, b], [a, { ...b, status: 'archived' }]]) {
    assert.throws(() => planTransfer(request(), pair, funded()), /active/);
  }
  for (const type of ['credit-card', 'loan', 'investment']) {
    const special = createAccount({ id: 'b', name: 'Special', type, currency: 'INR' });
    assert.throws(() => planTransfer(request(), [a, special], funded()), /Special account/);
  }
  const archived = { ...createAccount({ id: 'old', name: 'Old', type: 'wallet', currency: 'INR' }), status: 'archived' };
  assert.equal(planTransfer(request(), [...accounts, archived], [...funded(), event('old-opening', 'opening', 'old', 100)]).source.after.minorUnits, 60000);
});

test('amount must be positive safe Money in both endpoint currencies', () => {
  for (const amount of [money(0), money(-1), { currency: 'INR', minorUnits: 0.1 }, { currency: 'INR', minorUnits: Infinity },
    { currency: 'INR', minorUnits: Number.MAX_SAFE_INTEGER + 1 }, { currency: 'INR', minorUnits: '1' }, { ...money(1), extra: true }, null]) {
    assert.throws(() => planTransfer({ ...request(), amount }, accounts, funded()));
  }
  assert.throws(() => planTransfer({ ...request(), amount: createMoney('USD', 1) }, accounts, funded()), /currency mismatch/);
  const usd = createAccount({ id: 'b', name: 'Bank', type: 'bank', currency: 'USD' });
  assert.throws(() => planTransfer(request(), [a, usd], [event('opening-a', 'opening', 'a', 100000)]), /currency mismatch/);
});

test('effective date cannot precede any supplied event; same-day history is included without time-order claims', () => {
  const later = event('later', 'income', 'a', 100000, '2026-12-08');
  assert.throws(() => planTransfer(request(), accounts, [later]), /precedes supplied history/);
  assert.throws(() => planTransfer({ ...request(), effectiveDate: '2026-12-05' }, accounts, funded()), /precedes supplied history/);
  assert.equal(planTransfer(request(), accounts, [event('today', 'income', 'a', 30000, '2026-12-07')]).source.after.minorUnits, 0);
  assert.throws(() => planTransfer(request(), accounts, [...funded(), event('later-other', 'income', 'b', 1, '2026-12-08')]), /precedes supplied history/);
});

test('canonical metadata, IDs and strict request shape are required', () => {
  for (const input of [null, [], {}, Object.create(request()), { ...request(), fee: money(1) },
    { ...request(), sourceAccountId: ' a' }, { ...request(), destinationAccountId: '' }, { ...request(), eventId: '' },
    { ...request(), sourceEntryId: ' ' }, { ...request(), destinationEntryId: 'bad\n' }, { ...request(), operationKey: '' },
    { ...request(), effectiveDate: '2026-02-29' }, { ...request(), recordedAt: '2026-12-07T02:00:00Z' }]) {
    assert.throws(() => planTransfer(input, accounts, funded()));
  }
  assert.throws(() => planTransfer({ ...request(), destinationEntryId: request().sourceEntryId }, accounts, funded()), /Duplicate entry/);
});

test('existing event entry and raw operation key collisions reject rather than replay', () => {
  const first = funded()[0];
  for (const override of [{ eventId: first.header.id }, { sourceEntryId: first.entries[0].id },
    { destinationEntryId: first.entries[0].id }, { operationKey: first.header.operationKey }]) {
    assert.throws(() => planTransfer({ ...request(), ...override }, accounts, funded()), /Duplicate/);
  }
  const plan = planTransfer(request(1), accounts, funded());
  assert.throws(() => planTransfer(request(1), accounts, [...funded(), plan.event]), /Duplicate/);
});

test('invalid whole history, reversal, negative opening and duplicate accounts fail closed', () => {
  const reversal = event('rev', 'reversal', 'a', -1);
  for (const history of [[...funded(), event('bad', 'income', 'missing', 1)],
    [...funded(), event('bad', 'income', 'b', 1, '2026-12-06', 'USD')], [...funded(), funded()[0]],
    [event('negative', 'opening', 'a', -1)], [...funded(), { ...reversal, header: { ...reversal.header, originalEventId: 'old' } }],
    [...funded(), event('bad-transfer', 'transfer', 'a', -1)]]) {
    assert.throws(() => planTransfer(request(), accounts, history));
  }
  assert.throws(() => planTransfer(request(), [a, b, a], funded()), /Duplicate account/);
});

test('destination overflow rejects even when aggregate net position remains representable', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const c = createAccount({ id: 'c', name: 'Other', type: 'wallet', currency: 'INR' });
  const history = [event('oa', 'opening', 'a', 1), event('ob', 'opening', 'b', max), event('ec', 'expense', 'c', -1)];
  assert.equal(projectLedgerBalances([a, b, c], history).currencies[0].balance.minorUnits, max);
  assert.throws(() => planTransfer(request(1), [a, b, c], history), RangeError);
});

test('safe boundary and other currency totals remain exact', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const usd = createAccount({ id: 'usd', name: 'USD', type: 'wallet', currency: 'USD' });
  const history = [event('oa', 'opening', 'a', max), event('usd-opening', 'opening', 'usd', 7, '2026-12-06', 'USD')];
  const plan = planTransfer(request(max), [a, b, usd], history);
  assert.equal(plan.source.after.minorUnits, 0);
  assert.equal(plan.destination.after.minorUnits, max);
  assert.deepEqual(projectLedgerBalances([a, b, usd], [...history, plan.event]).currencies,
    projectLedgerBalances([a, b, usd], history).currencies);
});

test('both supplied and resulting projections must have representable totals', () => {
  const max = Number.MAX_SAFE_INTEGER;
  assert.throws(() => planTransfer(request(1), accounts, [event('oa', 'opening', 'a', max), event('ob', 'opening', 'b', 1)]), RangeError);
  const history = [event('i1', 'income', 'a', max), event('i2', 'income', 'a', 1), event('e', 'expense', 'a', -1)];
  assert.throws(() => planTransfer(request(1), accounts, history), RangeError);
});

test('plan is deterministic across supplied event permutations and deeply frozen without mutation', () => {
  const input = request();
  const history = funded();
  const before = JSON.stringify([input, accounts, history]);
  const plan = planTransfer(input, accounts, history);
  assert.deepEqual(planTransfer(input, accounts, [...history].reverse()), plan);
  assert.equal(JSON.stringify([input, accounts, history]), before);
  for (const value of [plan, plan.source, plan.destination, plan.source.before, plan.destination.after,
    plan.event, plan.event.header, plan.event.entries, plan.event.entries[0], plan.event.entries[0].money]) assert.ok(Object.isFrozen(value));
  input.eventId = 'changed';
  assert.equal(plan.event.header.id, 'transfer-1');
});
