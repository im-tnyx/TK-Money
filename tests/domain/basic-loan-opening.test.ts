import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening, confirmBasicLoanOpening } from '../../src/domain/accounts/loan/basic-opening';

const base = { model: BASIC_LOAN_CALCULATION_MODEL, asOf: '2026-12-10', terms: {
  name: 'Synthetic Loan', currency: 'INR', principal: '100000', emiAmount: '5000',
  fees: '1000', otherCharges: '500', interestRate: '12',
  startDate: '2025-12-10', firstEmiDate: '2026-01-10',
} };
const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });

function preview(input: unknown = base) {
  const result = prepareBasicLoanOpening(input);
  assert.equal(result.status, 'confirmation-required');
  return result;
}
function attestation(input: unknown = base) {
  return { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: preview(input).confirmationKey };
}
function confirmed(input: unknown = base) {
  const result = confirmBasicLoanOpening(input, attestation(input));
  assert.equal(result.status, 'confirmed-candidate');
  return result;
}

test('Historical opening needs explicit attestation and never exposes signed opening Money in a preview', () => {
  const result = preview();
  assert.deepEqual(result.statement.projectedRemainingPrincipal, money(4926999));
  assert.equal(result.statement.installmentsThroughDate.length, 12);
  assert.deepEqual(confirmBasicLoanOpening(base, null), result);
  assert.equal(Object.hasOwn(result, 'openingAmount'), false);
  assert.equal(Object.hasOwn(result, 'account'), false);
  assert.equal(Object.hasOwn(result, 'opening'), false);
});

test('Exact confirmed schedule derives the signed opening position, not the whole original principal or EMI sum', () => {
  const result = confirmed();
  assert.equal(result.basis, 'user-attested-basic-schedule');
  assert.equal(result.effectiveDate, base.asOf);
  assert.deepEqual(result.openingAmount, money(-4926999));
  assert.equal(result.requiresOpeningEvent, true);
  assert.deepEqual(result.statement.scheduledPrincipalThroughDate, money(5073001));
  assert.deepEqual(result.statement.scheduledInterestThroughDate, money(926999));
  assert.deepEqual(result.statement.scheduledPaymentThroughDate, money(6000000));
  assert.equal(result.terms.principal.minorUnits, 10000000);
  for (const field of ['account', 'ledgerEvent', 'opening', 'events', 'entries', 'operationKey', 'paymentHistory', 'expense']) {
    assert.equal(Object.hasOwn(result, field), false);
  }
});

test('Before first installment, even a disbursed-loan original-principal candidate requires attestation', () => {
  const input = { ...base, asOf: base.terms.startDate };
  const pending = confirmBasicLoanOpening(input, null);
  assert.equal(pending.status, 'confirmation-required');
  assert.equal(pending.statement.installmentsThroughDate.length, 0);
  const result = confirmed(input);
  assert.deepEqual(result.openingAmount, money(-10000000));
  assert.equal(result.requiresOpeningEvent, true);
});

test('Fully paid schedule requires attestation; a confirmed zero never requires an opening event', () => {
  const input = { ...base, asOf: '2027-11-10' };
  const pending = preview(input);
  assert.deepEqual(pending.statement.projectedRemainingPrincipal, money(0));
  assert.equal(Object.hasOwn(pending, 'openingAmount'), false);
  const result = confirmed(input);
  assert.deepEqual(result.openingAmount, money(0));
  assert.equal(Object.is(result.openingAmount.minorUnits, -0), false);
  assert.equal(result.requiresOpeningEvent, false);
  assert.equal(Object.hasOwn(result, 'closed'), false);
});

test('Confirmation binds the effective civil date even when the installment prefix and debt are unchanged', () => {
  const original = attestation();
  const changed = { ...base, asOf: '2026-12-11' };
  assert.deepEqual(preview(changed).statement.projectedRemainingPrincipal, preview().statement.projectedRemainingPrincipal);
  assert.notEqual(preview(changed).confirmationKey, original.confirmationKey);
  assert.deepEqual(confirmBasicLoanOpening(changed, original), { status: 'confirmation-mismatch' });
});

test('A stale confirmation cannot survive changed name, currency, principal, EMI, rate, dates or charges', () => {
  const original = attestation();
  for (const patch of [{ name: 'Other Loan' }, { currency: 'USD' }, { principal: '110000' },
    { emiAmount: '6000' }, { interestRate: '13' }, { startDate: '2025-12-11', firstEmiDate: '2026-01-11' },
    { fees: '1001' }, { otherCharges: '501' }, { fees: '' }, { otherCharges: '0' }]) {
    const changed = { ...base, terms: { ...base.terms, ...patch } };
    assert.notEqual(preview(changed).confirmationKey, original.confirmationKey);
    assert.deepEqual(confirmBasicLoanOpening(changed, original), { status: 'confirmation-mismatch' });
  }
});

test('Equivalent admitted money text normalizes, but exact original rate text remains bound', () => {
  const equivalent = { ...base, terms: { ...base.terms, principal: '100000.00', fees: '1000.00' } };
  assert.deepEqual(preview(equivalent), preview());
  const changedRateText = { ...base, terms: { ...base.terms, interestRate: '12.00' } };
  assert.deepEqual(preview(changedRateText).statement.installmentsThroughDate, preview().statement.installmentsThroughDate);
  assert.deepEqual(confirmBasicLoanOpening(changedRateText, attestation()), { status: 'confirmation-mismatch' });
});

test('Missing, wrong or declined assertions cannot turn the projection into an opening amount', () => {
  const key = preview().confirmationKey;
  for (const value of [{ attestation: false, confirmationKey: key }, { attestation: 'other', confirmationKey: key },
    { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: '' },
    { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: key + ' ' }]) {
    const result = confirmBasicLoanOpening(base, value);
    assert.deepEqual(result, { status: 'confirmation-mismatch' });
    assert.ok(Object.isFrozen(result));
  }
  for (const value of [undefined, true, {}, { confirmationKey: key }, { ...attestation(), outstanding: 1 }]) {
    assert.throws(() => confirmBasicLoanOpening(base, value));
  }
});

test('Unsupported or incomplete terms cannot be confirmed using a valid confirmation from another draft', () => {
  const original = attestation();
  for (const [input, reason] of [
    [{ ...base, model: 'flat' }, 'unsupported-model'],
    [{ ...base, asOf: '2025-12-09' }, 'before-start'],
    [{ ...base, terms: { ...base.terms, interestRate: '' } }, 'missing-terms'],
    [{ ...base, terms: { ...base.terms, emiAmount: '' } }, 'missing-terms'],
    [{ ...base, terms: { ...base.terms, principal: '0' } }, 'nonpositive-amount'],
    [{ ...base, terms: { ...base.terms, emiAmount: '1000' } }, 'non-amortizing-emi'],
    [{ ...base, terms: { ...base.terms, firstEmiDate: '2026-01-11' } }, 'unsupported-first-period'],
  ] as const) {
    assert.deepEqual(prepareBasicLoanOpening(input), { status: 'unavailable', reason });
    assert.deepEqual(confirmBasicLoanOpening(input, original), { status: 'unavailable', reason });
  }
});

test('Same-currency candidate keeps original charges separate without treating optional blanks as zero', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const result = confirmed({ ...base, terms: { ...base.terms, currency, fees: '', otherCharges: '0.00' } });
    assert.deepEqual(result.openingAmount, money(-4926999, currency));
    assert.deepEqual(result.statement.scheduledPaymentThroughDate, money(6000000, currency));
    assert.equal(result.terms.fees, null);
    assert.deepEqual(result.terms.otherCharges, money(0, currency));
  }
  const result = confirmed();
  assert.deepEqual(result.terms.fees, money(100000));
  assert.deepEqual(result.terms.otherCharges, money(50000));
  assert.deepEqual(result.openingAmount, money(-4926999));
});

test('Untrusted caller-supplied balance, paid history, receipt or malformed terms are not admitted', () => {
  for (const input of [null, [], { ...base, outstanding: money(1) }, { ...base, confirmation: attestation() },
    { ...base, statement: preview().statement }, { ...base, asOf: '2026-12-10T00:00:00Z' },
    { ...base, terms: { ...base.terms, paidThrough: base.asOf } },
    { ...base, terms: { ...base.terms, openingAmount: '-1' } },
    { ...base, terms: { ...base.terms, fees: '-1' } },
    { ...base, terms: { ...base.terms, principal: '10000000' } }]) {
    assert.throws(() => prepareBasicLoanOpening(input));
    assert.throws(() => confirmBasicLoanOpening(input, attestation()));
  }
});

test('Deterministic confirmation candidate is immutable and detached from subsequently changed terms', () => {
  const input = { ...base, terms: { ...base.terms } }, proof = attestation(input);
  const result = confirmBasicLoanOpening(input, proof);
  assert.equal(result.status, 'confirmed-candidate');
  assert.deepEqual(result, confirmed());
  input.terms.principal = '90000';
  assert.deepEqual(result.openingAmount, money(-4926999));
  assert.deepEqual(confirmBasicLoanOpening(input, proof), { status: 'confirmation-mismatch' });
  for (const value of [result, result.terms, result.terms.principal, result.statement,
    result.statement.installmentsThroughDate, result.openingAmount]) assert.ok(Object.isFrozen(value));
});
