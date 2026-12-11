import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION,
  prepareBasicInvestmentOpening, confirmBasicInvestmentOpening } from '../../src/domain/accounts/investment/basic-opening';
import { validateNewOpeningAmount } from '../../src/domain/money/amount-policy';

const base = { model: BASIC_INVESTMENT_OPENING_MODEL, asOf: '2026-12-09', terms: {
  name: 'Synthetic Investment', currency: 'INR', amount: '100000.25', startDate: '2025-12-09', tenure: '36',
} };
const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });
function preview(input: unknown = base) {
  const result = prepareBasicInvestmentOpening(input);
  assert.equal(result.status, 'confirmation-required');
  return result;
}
function attestation(input: unknown = base) {
  return { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: preview(input).confirmationKey };
}
function confirmed(input: unknown = base) {
  const result = confirmBasicInvestmentOpening(input, attestation(input));
  assert.equal(result.status, 'confirmed-candidate');
  return result;
}

test('Existing Investment entered facts need explicit confirmation, not a computed balance or posting', () => {
  const result = preview();
  assert.equal(result.model, BASIC_INVESTMENT_OPENING_MODEL);
  assert.deepEqual(result.terms.amount, money(10000025));
  assert.equal(result.terms.startDate, '2025-12-09');
  assert.equal(result.effectiveDate, '2026-12-09');
  assert.deepEqual(confirmBasicInvestmentOpening(base, null), result);
  for (const field of ['openingAmount', 'requiresOpeningEvent', 'account', 'opening', 'balance', 'marketValue']) {
    assert.equal(Object.hasOwn(result, field), false);
  }
});

test('Exact existing-position confirmation produces positive signed opening Money only, never a funding or return event', () => {
  const result = confirmed();
  assert.equal(result.basis, 'user-attested-recorded-position');
  assert.equal(result.effectiveDate, base.asOf);
  assert.equal(result.attestation, BASIC_INVESTMENT_OPENING_ATTESTATION);
  assert.deepEqual(result.openingAmount, money(10000025));
  assert.equal(result.requiresOpeningEvent, true);
  assert.equal(result.terms.tenureMonths, 36);
  for (const field of ['account', 'accountId', 'opening', 'events', 'entries', 'operationKey', 'income',
    'expense', 'transfer', 'costBasis', 'marketValue', 'maturityDate', 'returns', 'profit', 'closed']) {
    assert.equal(Object.hasOwn(result, field), false);
  }
});

test('Explicit zero requires the same assertion and never requires a zero opening event', () => {
  const input = { ...base, terms: { ...base.terms, amount: '0.00', tenure: '0' } };
  assert.equal(Object.hasOwn(preview(input), 'openingAmount'), false);
  const result = confirmed(input);
  assert.deepEqual(result.openingAmount, money(0));
  assert.equal(Object.is(result.openingAmount.minorUnits, -0), false);
  assert.equal(result.requiresOpeningEvent, false);
  assert.equal(result.terms.tenureMonths, 0);
  assert.throws(() => prepareBasicInvestmentOpening({ ...input, terms: { ...input.terms, amount: '' } }));
});

test('Existing-position candidate keeps every supported currency and exact maximum input magnitude', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const result = confirmed({ ...base, terms: { ...base.terms, currency, amount: '9999999.99' } });
    assert.deepEqual(result.openingAmount, money(999999999, currency));
    assert.equal(result.terms.currency, currency);
    assert.equal(result.requiresOpeningEvent, true);
    const tiny = confirmed({ ...base, terms: { ...base.terms, currency, amount: '0.01' } });
    assert.deepEqual(tiny.openingAmount, money(1, currency));
  }
});

test('Start Date is not the opening effective date and must not follow the supplied as-of date', () => {
  const sameDay = { ...base, asOf: base.terms.startDate };
  assert.equal(confirmed(sameDay).effectiveDate, base.terms.startDate);
  const beforeStart = { ...base, asOf: '2025-12-08' };
  const unavailable = { status: 'unavailable', reason: 'before-start' };
  assert.deepEqual(prepareBasicInvestmentOpening(beforeStart), unavailable);
  assert.deepEqual(confirmBasicInvestmentOpening(beforeStart, attestation()), unavailable);
  const leap = { ...base, asOf: '2028-02-29', terms: { ...base.terms, startDate: '2028-02-29' } };
  assert.equal(confirmed(leap).effectiveDate, leap.asOf);
  for (const asOf of ['', '2027-02-29', '2026-12-09T00:00:00Z', '0000-01-01', null]) {
    assert.throws(() => prepareBasicInvestmentOpening({ ...base, asOf }));
  }
});

test('Attestation binds normalized name, currency, amount, original start, tenure and exact effective date', () => {
  const original = attestation();
  for (const patch of [{ name: 'Other investment' }, { currency: 'USD' }, { amount: '100000.26' },
    { startDate: '2025-12-10' }, { tenure: '' }, { tenure: '0' }, { tenure: '37' }]) {
    const changed = { ...base, terms: { ...base.terms, ...patch } };
    assert.notEqual(preview(changed).confirmationKey, original.confirmationKey);
    assert.deepEqual(confirmBasicInvestmentOpening(changed, original), { status: 'confirmation-mismatch' });
  }
  assert.deepEqual(confirmBasicInvestmentOpening({ ...base, asOf: '2026-12-10' }, original), { status: 'confirmation-mismatch' });
});

test('Equivalent input facts normalize, while optional blank differs from zero and future form origin remains separate', () => {
  const equivalent = { ...base, terms: { ...base.terms, name: ' Synthetic Investment ', amount: '0100000.25', tenure: '036' } };
  assert.deepEqual(preview(equivalent), preview());
  assert.deepEqual(confirmBasicInvestmentOpening(equivalent, attestation()), confirmed());
  const missing = { ...base, terms: { ...base.terms, tenure: '' } };
  const zero = { ...base, terms: { ...base.terms, tenure: '0' } };
  assert.equal(confirmed(missing).terms.tenureMonths, null);
  assert.equal(confirmed(zero).terms.tenureMonths, 0);
  assert.deepEqual(confirmed(missing).openingAmount, confirmed(zero).openingAmount);
  assert.deepEqual(confirmBasicInvestmentOpening(zero, attestation(missing)), { status: 'confirmation-mismatch' });
});

test('Missing or foreign model, malformed and wrong confirmation never admit a candidate', () => {
  const key = preview().confirmationKey;
  for (const model of [null, 'cost-basis', 'market-value', 'basic-loan-schedule-confirmed-v1']) {
    const input = { ...base, model };
    const expected = { status: 'unavailable', reason: 'unsupported-model' };
    assert.deepEqual(prepareBasicInvestmentOpening(input), expected);
    assert.deepEqual(confirmBasicInvestmentOpening(input, attestation()), expected);
  }
  for (const proof of [{ attestation: false, confirmationKey: key }, { attestation: 'other', confirmationKey: key },
    { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: '' },
    { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: key + ' ' }]) {
    const result = confirmBasicInvestmentOpening(base, proof);
    assert.deepEqual(result, { status: 'confirmation-mismatch' });
    assert.ok(Object.isFrozen(result));
  }
  for (const proof of [undefined, true, {}, { confirmationKey: key }, { ...attestation(), amount: 0 }]) {
    assert.throws(() => confirmBasicInvestmentOpening(base, proof));
  }
});

test('Untrusted financial fields, invalid money and foreign currency cannot bypass entered-term validation', () => {
  for (const input of [null, [], { ...base, balance: money(100) }, { ...base, openingAmount: money(1) },
    { ...base, effectiveDate: base.asOf }, { ...base, confirmation: attestation() }, { ...base, accountId: 'fake' },
    { ...base, terms: { ...base.terms, marketValue: '1000' } }, { ...base, terms: { ...base.terms, maturityDate: '2028-12-09' } },
    ...['-0', '-1', '', '1.001', '10000000', '1e2'].map(amount => ({ ...base, terms: { ...base.terms, amount } })),
    { ...base, terms: { ...base.terms, currency: 'JPY' } }, { ...base, terms: { ...base.terms, tenure: '1000' } }]) {
    assert.throws(() => prepareBasicInvestmentOpening(input));
    assert.throws(() => confirmBasicInvestmentOpening(input, attestation()));
  }
});

test('Review and confirmed opening are deterministic immutable snapshots detached from mutable raw inputs', () => {
  const input = { ...base, terms: { ...base.terms } }, original = attestation(input);
  const review = preview(input), result = confirmed(input);
  assert.deepEqual(result, confirmed());
  input.terms.amount = '500';
  assert.deepEqual(review.terms.amount, money(10000025));
  assert.deepEqual(result.openingAmount, money(10000025));
  assert.deepEqual(confirmBasicInvestmentOpening(input, original), { status: 'confirmation-mismatch' });
  for (const item of [review, review.terms, review.terms.amount, result, result.terms, result.openingAmount]) assert.ok(Object.isFrozen(item));
});

test('A confirmed domain candidate does not admit Investment through the existing basic account opening policy', () => {
  const result = confirmed();
  assert.throws(() => validateNewOpeningAmount('investment', result.openingAmount));
});
