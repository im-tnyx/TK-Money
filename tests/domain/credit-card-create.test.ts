import assert from 'node:assert/strict';
import test from 'node:test';
import { planCreditCardOpening, projectCreditCardDebt, type CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import { accountClassification } from '../../src/domain/accounts/account-type';
import { projectLedgerBalances } from '../../src/domain/ledger/balance';
import { planNewAccountOpening } from '../../src/domain/ledger/opening';

const opening = { eventId: 'synthetic-card-event', entryId: 'synthetic-card-entry',
  operationKey: 'synthetic-card-opening', recordedAt: '2026-12-09T00:00:00.000Z' } as const;
const card: CreditCardCreateCommand = {
  kind: 'credit-card', name: ' Test Card ', currency: 'INR', accountId: 'synthetic-card',
  creditLimit: '100000', availableLimit: { amount: '75000', observedAt: '2026-12-08T12:30:00.000Z', source: 'manual-confirmed' },
  confirmedOpeningDebt: '12345.67', billingDay: 31, dueDay: 15,
  effectiveDate: '2026-12-09', operationKey: 'synthetic-card-create', opening,
};

test('Credit Card creates one exact signed historical opening, independent of the limits', () => {
  const result = planCreditCardOpening(card);
  assert.deepEqual(result.account, { id: card.accountId, name: 'Test Card', type: 'credit-card', currency: 'INR', status: 'active' });
  assert.equal(accountClassification(result.account.type), 'liability');
  assert.equal(result.metadata.creditLimit.minorUnits, 10000000);
  assert.equal(result.metadata.availableLimit.amount.minorUnits, 7500000);
  assert.equal(result.metadata.availableLimit.observedAt, card.availableLimit.observedAt);
  assert.equal(result.metadata.availableLimit.source, 'manual-confirmed');
  assert.ok(result.opening);
  assert.deepEqual(result.opening.header, { id: opening.eventId, kind: 'opening', effectiveDate: card.effectiveDate,
    recordedAt: opening.recordedAt, operationKey: opening.operationKey });
  assert.deepEqual(result.opening.entries, [{ id: opening.entryId, eventId: opening.eventId, accountId: card.accountId,
    money: { currency: 'INR', minorUnits: -1234567 } }]);
  assert.equal(result.operationKey, card.operationKey);
  assert.equal(result.effectiveDate, card.effectiveDate);
  assert.deepEqual(projectCreditCardDebt(result.opening.entries[0].money),
    { outstanding: { currency: 'INR', minorUnits: 1234567 }, balancePayable: null });
});

test('Explicit zero debt emits no event even when availability differs from the limit', () => {
  for (const confirmedOpeningDebt of ['0', '0.00']) {
    const result = planCreditCardOpening({ ...card, confirmedOpeningDebt, opening: null });
    assert.equal(result.opening, null);
    assert.equal(result.operationKey, card.operationKey);
    assert.equal(result.metadata.availableLimit.amount.minorUnits, 7500000);
  }
  const missing: Record<string, unknown> = { ...card, opening: null };
  delete missing.confirmedOpeningDebt;
  assert.throws(() => planCreditCardOpening(missing));
  for (const confirmedOpeningDebt of ['', null, undefined]) {
    assert.throws(() => planCreditCardOpening({ ...card, confirmedOpeningDebt, opening: null }));
  }
});

test('Availability is a separate observation, including equal-to-limit and zero observations', () => {
  for (const amount of ['0', '100000']) {
    const result = planCreditCardOpening({ ...card, availableLimit: { ...card.availableLimit, amount } });
    assert.equal(result.opening?.entries[0].money.minorUnits, -1234567);
  }
  assert.throws(() => planCreditCardOpening({ ...card, creditLimit: '0', confirmedOpeningDebt: '0', opening: null }));
  assert.throws(() => planCreditCardOpening({ ...card, availableLimit: { ...card.availableLimit, amount: '100000.01' } }));
  assert.throws(() => planCreditCardOpening({ ...card, confirmedOpeningDebt: '100000.01' }));
});

test('Credit Card accepts exact product boundaries and all four posting currencies', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
    const result = planCreditCardOpening({ ...card, currency, creditLimit: '9999999.99',
      availableLimit: { ...card.availableLimit, amount: '0.01' }, confirmedOpeningDebt: '9999999.99' });
    assert.equal(result.metadata.creditLimit.minorUnits, 999999999);
    assert.deepEqual(result.metadata.availableLimit.amount, { currency, minorUnits: 1 });
    assert.deepEqual(result.opening?.entries[0].money, { currency, minorUnits: -999999999 });
  }
  assert.throws(() => planCreditCardOpening({ ...card, currency: 'JPY' }));
});

test('All three monetary inputs reject malformed, negative, incomplete and over-cap values', () => {
  for (const value of ['', ' ', '-0', '-1', '+1', '1.', '.', '.1', '1e3', '1,000', '00000000',
    '0.001', '10000000', '1\n', 1, null]) {
    assert.throws(() => planCreditCardOpening({ ...card, creditLimit: value }));
    assert.throws(() => planCreditCardOpening({ ...card, confirmedOpeningDebt: value }));
    assert.throws(() => planCreditCardOpening({ ...card, availableLimit: { ...card.availableLimit, amount: value } }));
  }
});

test('Day preferences are validated independently, with no fabricated statement dates', () => {
  for (const [billingDay, dueDay] of [[1, 1], [31, 1], [29, 30], [31, 31]]) {
    const result = planCreditCardOpening({ ...card, billingDay, dueDay });
    assert.equal(result.metadata.billingDay, billingDay);
    assert.equal(result.metadata.dueDay, dueDay);
    assert.equal(Object.hasOwn(result.metadata, 'statementDate'), false);
    assert.equal(Object.hasOwn(result.metadata, 'paymentDueDate'), false);
  }
  for (const value of [0, 32, 1.5, NaN, Infinity, '15', null]) {
    assert.throws(() => planCreditCardOpening({ ...card, billingDay: value }));
    assert.throws(() => planCreditCardOpening({ ...card, dueDay: value }));
  }
});

test('Opening metadata and exact create identity cannot be inferred, reused or smuggled', () => {
  for (const input of [null, { ...card, kind: 'bank' }, { ...card, name: ' ' }, { ...card, name: 'x'.repeat(31) },
    { ...card, accountId: '' }, { ...card, operationKey: ' bad' }, { ...card, effectiveDate: '2026-02-29' },
    { ...card, opening: null }, { ...card, confirmedOpeningDebt: '0' },
    { ...card, opening: { ...opening, operationKey: card.operationKey } },
    { ...card, opening: { ...opening, eventId: '' } }, { ...card, opening: { ...opening, entryId: ' bad' } },
    { ...card, opening: { ...opening, recordedAt: '2026-12-09T00:00:00Z' } },
    { ...card, opening: { ...opening, extra: true } }, { ...card, outstanding: '0' }, { ...card, cardNumber: 'synthetic' },
    { ...card, cvv: 'synthetic' }, { ...card, statementBalance: '0' }]) {
    assert.throws(() => planCreditCardOpening(input));
  }
});

test('Availability observation requires explicit source and canonical UTC timestamp', () => {
  for (const availableLimit of [null, { amount: '1' },
    { ...card.availableLimit, source: 'automatic' }, { ...card.availableLimit, observedAt: '2026-12-08' },
    { ...card.availableLimit, observedAt: '2026-02-29T00:00:00.000Z' },
    { ...card.availableLimit, observedAt: '2026-12-08T24:00:00.000Z' },
    { ...card.availableLimit, currency: 'USD' }, { ...card.availableLimit, pin: 'synthetic' }]) {
    assert.throws(() => planCreditCardOpening({ ...card, availableLimit }));
  }
});

test('Opening plan is detached and deeply immutable', () => {
  const mutableOpening: Record<keyof typeof opening, string> = { ...opening };
  const input = { ...card, opening: mutableOpening, availableLimit: { ...card.availableLimit } };
  const result = planCreditCardOpening(input);
  input.opening.entryId = 'changed';
  input.availableLimit.amount = '0';
  assert.equal(result.opening?.entries[0].id, opening.entryId);
  assert.equal(result.metadata.availableLimit.amount.minorUnits, 7500000);
  assert.equal(input.name, ' Test Card ');
  assert.ok(result.opening);
  for (const value of [result, result.account, result.metadata, result.metadata.creditLimit, result.metadata.availableLimit,
    result.metadata.availableLimit.amount, result.opening, result.opening.header, result.opening.entries,
    result.opening.entries[0], result.opening.entries[0].money]) assert.ok(Object.isFrozen(value));
});

test('Debt projection preserves exact verified historical magnitudes, unknown payable and zero', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
    for (const minorUnits of [0, -1, -999999999, Number.MIN_SAFE_INTEGER]) {
      const projected = projectCreditCardDebt({ currency, minorUnits });
      assert.deepEqual(projected, { outstanding: { currency, minorUnits: Math.abs(minorUnits) }, balancePayable: null });
      assert.ok(Object.isFrozen(projected));
      assert.ok(Object.isFrozen(projected.outstanding));
    }
  }
  for (const input of [{ currency: 'INR', minorUnits: 1 }, { currency: 'JPY', minorUnits: -1 },
    { currency: 'INR', minorUnits: -1.5 }, { currency: 'INR', minorUnits: -9007199254740992 },
    { currency: 'INR', minorUnits: -1, payable: 0 }, null]) {
    assert.throws(() => projectCreditCardDebt(input));
  }
});

test('Basic history and basic opening still reject special accounts', () => {
  const result = planCreditCardOpening(card);
  assert.ok(result.opening);
  assert.throws(() => projectLedgerBalances([result.account], [result.opening]), /Special account policy/);
  const { id, name, type, currency } = result.account;
  assert.throws(() => planNewAccountOpening({ id, name, type, currency }, result.opening!.entries[0].money,
    null, [], []), /Special account policy/);
});
