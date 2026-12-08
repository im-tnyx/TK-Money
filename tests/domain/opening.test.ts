import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { planAccountOpening, planNewAccountOpening } from '../../src/domain/ledger/opening';
import { projectLedgerBalances } from '../../src/domain/ledger/balance';

const input = { id: 'new', name: '  Daily Cash  ', type: 'cash', currency: 'INR' } as const;
const meta = { eventId: 'opening-event', entryId: 'opening-entry', operationKey: 'opening-key',
  effectiveDate: '2026-12-07', recordedAt: '2026-12-06T22:30:00.000Z' } as const;
const money = (amount: number) => createMoney('INR', amount);
const existingInput = { ...input, id: 'existing' };
const existing = createAccount(existingInput);
const existingPlan = () => planAccountOpening(existingInput, money(100), meta, [], []);

test('zero opening creates active account candidate without ledger event or fabricated identity', () => {
  const plan = planAccountOpening(input, money(0), null, [], []);
  assert.deepEqual(plan.account, { ...input, name: 'Daily Cash', status: 'active' });
  assert.equal(plan.opening, null);
  assert.ok(Object.isFrozen(plan));
  assert.ok(Object.isFrozen(plan.account));
  assert.throws(() => planAccountOpening(input, money(0), meta, [], []), /Zero opening requires null/);
  assert.throws(() => planAccountOpening(input, money(0), undefined, [], []));
});

test('positive opening has supplied identity dates and exactly one matching entry; no income', () => {
  const plan = planAccountOpening(input, money(125075), meta, [], []);
  assert.ok(plan.opening);
  assert.deepEqual(plan.opening.header, { id: meta.eventId, kind: 'opening', operationKey: meta.operationKey,
    effectiveDate: meta.effectiveDate, recordedAt: meta.recordedAt });
  assert.deepEqual(plan.opening.entries, [{ id: meta.entryId, eventId: meta.eventId, accountId: input.id, money: money(125075) }]);
  const projection = projectLedgerBalances([plan.account], [plan.opening]);
  assert.deepEqual(projection.currencies[0], { currency: 'INR', balance: money(125075), income: money(0), expense: money(0) });
  assert.ok(Object.isFrozen(plan.opening.entries[0].money));
});

test('basic cash bank wallet candidates work in every approved posting currency', () => {
  for (const type of ['cash', 'bank', 'wallet']) for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const plan = planAccountOpening({ ...input, type, currency }, createMoney(currency, 1), meta, [], []);
    assert.equal(plan.account.type, type);
    assert.equal(plan.opening?.entries[0].money.currency, currency);
  }
});

test('negative, unsupported types, currency mismatches and malformed inputs reject', () => {
  assert.throws(() => planAccountOpening(input, money(-1), meta, [], []), /Negative opening/);
  assert.throws(() => planAccountOpening(input, createMoney('USD', 1), meta, [], []), /currency mismatch/);
  for (const type of ['credit-card', 'loan', 'investment']) assert.throws(() => planAccountOpening({ ...input, type }, money(0), null, [], []), /Special account/);
  for (const amount of [null, { currency: 'INR', minorUnits: 0.1 }, { currency: 'INR', minorUnits: Infinity }, { ...money(1), extra: true }]) {
    assert.throws(() => planAccountOpening(input, amount, meta, [], []));
  }
  assert.throws(() => planAccountOpening({ ...input, status: 'archived' }, money(1), meta, [], []));
});

test('nonzero opening requires canonical metadata without extras and keeps safe bounds', () => {
  for (const metadata of [null, {}, { ...meta, eventId: '' }, { ...meta, entryId: ' ' }, { ...meta, operationKey: 'x\n' },
    { ...meta, effectiveDate: '2026-02-29' }, { ...meta, recordedAt: '2026-12-07T00:00:00Z' }, { ...meta, extra: 'x' }]) {
    assert.throws(() => planAccountOpening(input, money(1), metadata, [], []));
  }
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(planAccountOpening(input, money(max), meta, [], []).opening?.entries[0].money.minorUnits, max);
});

test('existing active or archived account identity blocks creation even with zero opening', () => {
  for (const prior of [createAccount(input), { ...createAccount(input), status: 'archived' }]) {
    assert.throws(() => planAccountOpening(input, money(0), null, [prior], []), /already exists/);
    assert.throws(() => planAccountOpening(input, money(1), meta, [prior], []), /already exists/);
  }
});

test('positive plan rejects global event entry and raw operation key collisions in supplied history', () => {
  const prior = existingPlan();
  const unique = { ...meta, eventId: 'new-event', entryId: 'new-entry', operationKey: 'new-key' };
  for (const field of ['eventId', 'entryId', 'operationKey'] as const) {
    assert.throws(() => planAccountOpening(input, money(1), { ...unique, [field]: meta[field] }, [prior.account], [prior.opening]), /Duplicate/);
  }
  const plan = planAccountOpening(input, money(1), unique, [prior.account], [prior.opening]);
  assert.equal(plan.opening?.header.id, unique.eventId);
});

test('opening plans reject corrupt supplied history even when opening is zero', () => {
  const prior = existingPlan();
  assert.throws(() => planAccountOpening(input, money(0), null, [existing], [prior.opening, prior.opening]));
  assert.throws(() => planAccountOpening(input, money(0), null, [], [prior.opening]));
  assert.throws(() => planAccountOpening(input, money(0), null, [existing], null));
});

test('new opening bounds permit signed Bank only and preserve exact non-income/non-expense history', () => {
  const p = 999999999;
  for (const type of ['cash', 'bank', 'wallet'] as const) {
    for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
      const account = { ...input, type, currency };
      const max = planNewAccountOpening(account, createMoney(currency, p), meta, [], []);
      assert.equal(max.opening?.entries[0].money.minorUnits, p);
      assert.throws(() => planNewAccountOpening(account, createMoney(currency, p + 1), meta, [], []));
      if (type !== 'bank') {
        assert.throws(() => planNewAccountOpening(account, createMoney(currency, -1), meta, [], []), /Negative opening/);
      } else {
        const plan = planNewAccountOpening(account, createMoney(currency, -p), meta, [], []);
        const projection = projectLedgerBalances([plan.account], [plan.opening]);
        assert.deepEqual(projection.accounts[0].balance, createMoney(currency, -p));
        assert.deepEqual(projection.currencies[0], { currency, balance: createMoney(currency, -p),
          income: createMoney(currency, 0), expense: createMoney(currency, 0) });
        assert.throws(() => planNewAccountOpening(account, createMoney(currency, -p - 1), meta, [], []));
      }
      assert.equal(planNewAccountOpening(account, createMoney(currency, 0), null, [], []).opening, null);
    }
  }
  assert.equal(planAccountOpening(input, money(p + 1), meta, [], []).opening?.entries[0].money.minorUnits, p + 1);
});
