import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { projectLedgerBalances, deriveAccountBalance } from '../../src/domain/ledger/balance';
import { planReversal, planCorrection } from '../../src/domain/ledger/reversal';
import { planTransfer } from '../../src/domain/ledger/transfer';
import { validateEventHeader } from '../../src/domain/ledger/event';
import { validateBasicLedgerHistory } from '../../src/domain/ledger/history';

const a = createAccount({ id: 'a', name: 'Cash', type: 'cash', currency: 'INR' });
const b = createAccount({ id: 'b', name: 'Bank', type: 'bank', currency: 'INR' });
const accounts = [a, b];
const money = (units: number) => createMoney('INR', units);
const event = (id: string, kind: string, lines: readonly (readonly [string, number])[]) => ({
  header: { id, kind, effectiveDate: '2026-12-06', recordedAt: '2026-12-06T01:00:00.000Z', operationKey: `key-${id}` },
  entries: lines.map(([accountId, units], index) => ({ id: `${id}-${index}`, eventId: id, accountId, money: money(units) })),
});
const opening = () => event('opening', 'opening', [['a', 100000]]);
const income = () => event('income', 'income', [['a', 50000]]);
const expense = () => event('expense', 'expense', [['a', -20000]]);
const transfer = () => event('transfer', 'transfer', [['a', -30000], ['b', 30000]]);
const request = (originalEventId = 'income', count = 1) => ({ originalEventId, eventId: 'reversal',
  entryIds: Array.from({ length: count }, (_, index) => `reverse-${index}`), operationKey: 'reverse-key',
  effectiveDate: '2026-12-07', recordedAt: '2026-12-07T01:00:00.000Z' });
const correction = (originalEventId = 'income', count = 1, units = 30000) => {
  const { originalEventId: id, ...reversal } = request(originalEventId, count);
  return { originalEventId: id, reversal, replacement: { eventId: 'replacement', entryIds: Array.from({ length: count }, (_, index) => `replace-${index}`),
    operationKey: 'replace-key', amount: money(units) } };
};

test('income reversal preserves original and removes reversed income from all-history flows', () => {
  const history = [opening(), income(), expense()];
  const before = JSON.stringify(history);
  const plan = planReversal(request(), accounts, history);
  assert.deepEqual(plan.reversal.entries[0].money, money(-50000));
  assert.deepEqual(plan.before.currencies[0], { currency: 'INR', balance: money(130000), income: money(50000), expense: money(20000) });
  assert.deepEqual(plan.after.currencies[0], { currency: 'INR', balance: money(80000), income: money(0), expense: money(20000) });
  assert.equal(JSON.stringify(history), before);
  assert.deepEqual(deriveAccountBalance('a', accounts, [...history, plan.reversal]), money(80000));
});

test('expense reversal restores balance and removes expense without counting it as income', () => {
  const plan = planReversal(request('expense'), accounts, [opening(), expense()]);
  assert.deepEqual(plan.reversal.entries[0].money, money(20000));
  assert.deepEqual(plan.after.currencies[0], { currency: 'INR', balance: money(100000), income: money(0), expense: money(0) });
});

test('transfer reversal negates both accounts and leaves currency net and flows unchanged', () => {
  const history = [opening(), transfer()];
  const plan = planReversal(request('transfer', 2), accounts, history);
  assert.deepEqual(plan.reversal.entries.map(({ accountId, money: amount }) => [accountId, amount.minorUnits]), [['a', 30000], ['b', -30000]]);
  assert.deepEqual(plan.after.accounts.map(({ balance }) => balance.minorUnits), [100000, 0]);
  assert.deepEqual(plan.before.currencies, plan.after.currencies);
  const reordered = { ...plan.reversal, entries: [...plan.reversal.entries].reverse() };
  assert.deepEqual(projectLedgerBalances(accounts, [reordered, ...history.reverse()]), plan.after);
});

test('amount-only correction has reciprocal links, net flows and no intermediate result', () => {
  const history = [opening(), income(), expense()];
  const plan = planCorrection(correction(), accounts, history);
  assert.equal(plan.reversal.header.kind, 'reversal');
  if (plan.reversal.header.kind !== 'reversal') throw new Error('Expected reversal');
  assert.equal(plan.reversal.header.replacementEventId, 'replacement');
  assert.ok('replacesEventId' in plan.replacement.header);
  if (!('replacesEventId' in plan.replacement.header)) throw new Error('Expected replacement');
  assert.equal(plan.replacement.header.replacesEventId, 'income');
  assert.deepEqual(plan.after.currencies[0], { currency: 'INR', balance: money(110000), income: money(30000), expense: money(20000) });
  assert.deepEqual(projectLedgerBalances(accounts, [plan.replacement, ...history, plan.reversal]), plan.after);
  assert.throws(() => projectLedgerBalances(accounts, [...history, plan.reversal]), /correction pair/);
  assert.throws(() => projectLedgerBalances(accounts, [...history, plan.replacement]), /reciprocal/);
});

test('expense and transfer corrections retain kind, accounts and signs', () => {
  const expensePlan = planCorrection(correction('expense', 1, 10000), accounts, [opening(), expense()]);
  assert.equal(expensePlan.replacement.header.kind, 'expense');
  assert.deepEqual(expensePlan.after.currencies[0], { currency: 'INR', balance: money(90000), income: money(0), expense: money(10000) });
  const transferPlan = planCorrection(correction('transfer', 2, 10000), accounts, [opening(), transfer()]);
  assert.deepEqual(transferPlan.replacement.entries.map(({ money }) => money.minorUnits), [-10000, 10000]);
  assert.deepEqual(transferPlan.after.accounts.map(({ balance }) => balance.minorUnits), [90000, 10000]);
  assert.deepEqual(transferPlan.before.currencies, transferPlan.after.currencies);
});

test('correction validates final combined candidate rather than requiring a funded standalone reversal', () => {
  const history = [income(), event('spent', 'expense', [['a', -45000]])];
  assert.throws(() => planReversal(request(), accounts, history), /Insufficient/);
  const plan = planCorrection(correction('income', 1, 47000), accounts, history);
  assert.deepEqual(plan.after.accounts[0].balance, money(2000));
  assert.throws(() => planCorrection(correction('income', 1, 44000), accounts, history), /Insufficient/);
});

test('missing opening reversal and replacement targets are rejected; duplicate reversal cannot post', () => {
  const history = [opening(), income()];
  for (const id of ['missing', 'opening']) assert.throws(() => planReversal(request(id), accounts, history), /Unsupported or missing/);
  const plan = planReversal(request(), accounts, history);
  assert.throws(() => planReversal(request('reversal'), accounts, [...history, plan.reversal]), /Unsupported or missing/);
  assert.throws(() => planReversal(request(), accounts, [...history, plan.reversal]), /Duplicate reversal/);
  const corrected = planCorrection(correction(), accounts, history);
  assert.throws(() => planReversal(request('replacement'), accounts, [...history, corrected.reversal, corrected.replacement]), /Unsupported or missing/);
});

test('partial wrong or duplicate account negation and missing original fail history validation', () => {
  const history = [opening(), transfer()];
  const { reversal } = planReversal(request('transfer', 2), accounts, history);
  const bad = [ { ...reversal, entries: reversal.entries.slice(0, 1) },
    { ...reversal, entries: [{ ...reversal.entries[0], money: money(29999) }, reversal.entries[1]] },
    { ...reversal, entries: [reversal.entries[0], { ...reversal.entries[1], accountId: 'a' }] } ];
  for (const candidate of bad) assert.throws(() => projectLedgerBalances(accounts, [...history, candidate]));
  assert.throws(() => projectLedgerBalances(accounts, [reversal]), /Reversal history/);
  const duplicate = { header: { ...reversal.header, id: 'r2', operationKey: 'r2-key' }, entries: reversal.entries.map((entry, index) => ({ ...entry, eventId: 'r2', id: `r2-${index}` })) };
  assert.throws(() => projectLedgerBalances(accounts, [...history, reversal, duplicate]), /Duplicate reversal/);
});

test('malformed pair and incompatible replacement account, kind, dates or direction reject', () => {
  const history = [opening(), income()];
  const { reversal, replacement } = planCorrection(correction(), accounts, history);
  for (const header of [{ ...replacement.header, replacesEventId: 'missing' }, { ...replacement.header, kind: 'expense' },
    { ...replacement.header, effectiveDate: '2026-12-08' }, { ...replacement.header, recordedAt: '2026-12-07T01:01:00.000Z' }]) {
    assert.throws(() => projectLedgerBalances(accounts, [...history, reversal, { ...replacement, header }]));
  }
  assert.throws(() => projectLedgerBalances(accounts, [...history, reversal, { ...replacement, entries: [{ ...replacement.entries[0], accountId: 'b' }] }]), /replacement account/);
  assert.throws(() => projectLedgerBalances(accounts, [...history, reversal, { ...replacement, entries: [{ ...replacement.entries[0], money: money(-1) }] }]));
  assert.throws(() => projectLedgerBalances(accounts, [...history, { ...reversal, header: { ...reversal.header, replacementEventId: 'wrong' } }, replacement]));
});

test('archived historical records remain readable; new plans require active affected accounts', () => {
  const history = [opening(), income()];
  const { reversal } = planReversal(request(), accounts, history);
  const archived = [{ ...a, status: 'archived' }, b];
  assert.deepEqual(deriveAccountBalance('a', archived, [...history, reversal]), money(100000));
  assert.throws(() => planReversal(request(), archived, history), /active/);
  assert.throws(() => planCorrection(correction(), archived, history), /active/);
});

test('date guards prevent new candidates before supplied history and reject earlier historic reversal', () => {
  const history = [opening(), income()];
  assert.throws(() => planReversal({ ...request(), effectiveDate: '2026-12-05' }, accounts, history), /precedes supplied/);
  const future = event('future', 'income', [['b', 1]]);
  future.header.effectiveDate = '2026-12-08';
  assert.throws(() => planCorrection(correction(), accounts, [...history, future]), /precedes supplied/);
  const { reversal } = planReversal(request(), accounts, history);
  assert.throws(() => projectLedgerBalances(accounts, [...history, { ...reversal, header: { ...reversal.header, effectiveDate: '2026-12-05' } }]), /precedes original/);
});

test('malformed identity, entry counts, raw keys and amount reject', () => {
  const history = [opening(), income()];
  for (const input of [{ ...request(), eventId: 'income' }, { ...request(), entryIds: ['income-0'] },
    { ...request(), operationKey: 'key-income' }, { ...request(), entryIds: [] }, { ...request(), entryIds: Array(1) },
    { ...request(), extra: true }, { ...request(), recordedAt: '2026-12-07' }]) assert.throws(() => planReversal(input, accounts, history));
  for (const amount of [money(0), money(-1), createMoney('USD', 1), { currency: 'INR', minorUnits: 0.1 }]) {
    const input = correction();
    assert.throws(() => planCorrection({ ...input, replacement: { ...input.replacement, amount } }, accounts, history));
  }
  const input = correction();
  assert.throws(() => planCorrection({ ...input, replacement: { ...input.replacement, operationKey: input.reversal.operationKey } }, accounts, history), /Duplicate operation/);
  assert.throws(() => planCorrection({ ...input, replacement: { ...input.replacement, eventId: input.reversal.eventId } }, accounts, history));
  assert.throws(() => validateEventHeader({ ...income().header, replacesEventId: 'income' }));
  assert.throws(() => validateEventHeader({ ...opening().header, replacesEventId: 'old' }));
  assert.throws(() => validateEventHeader({ ...income().header, replacesEventId: undefined }));
});

test('unsafe resulting balances and insufficient transfer reversal reject', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const history = [event('o', 'opening', [['a', max]]), expense(), event('i', 'income', [['a', 20000]])];
  assert.throws(() => planReversal(request('expense'), accounts, history), RangeError);
  assert.throws(() => planReversal(request('transfer', 2), accounts, [opening(), transfer(), event('spent', 'expense', [['b', -1]])]), /Insufficient/);
});

test('valid corrected history feeds later transfer plan without duplicate flow counts', () => {
  const history = [opening(), income()];
  const corrected = planCorrection(correction(), accounts, history);
  const combined = [...history, corrected.reversal, corrected.replacement];
  const plan = planTransfer({ sourceAccountId: 'a', destinationAccountId: 'b', amount: money(20000), eventId: 'later-transfer',
    sourceEntryId: 'later-debit', destinationEntryId: 'later-credit', operationKey: 'later-key', effectiveDate: '2026-12-08', recordedAt: '2026-12-08T01:00:00.000Z' }, accounts, combined);
  assert.deepEqual(plan.source.after, money(110000));
  assert.deepEqual(projectLedgerBalances(accounts, [...combined, plan.event]).currencies, corrected.after.currencies);
});

test('plans and validated history are deeply frozen and deterministic under history permutation', () => {
  const history = [opening(), income()];
  const input = correction();
  const before = JSON.stringify([input, history]);
  const plan = planCorrection(input, accounts, history);
  assert.deepEqual(planCorrection(input, accounts, [...history].reverse()), plan);
  assert.equal(JSON.stringify([input, history]), before);
  const validated = validateBasicLedgerHistory(accounts, [...history, plan.reversal, plan.replacement]);
  for (const value of [plan, plan.reversal, plan.replacement, plan.reversal.header, plan.replacement.entries, plan.after,
    plan.after.currencies[0].income, validated.events, validated.events[0]]) assert.ok(Object.isFrozen(value));
});
