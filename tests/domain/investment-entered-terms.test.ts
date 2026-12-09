import assert from 'node:assert/strict';
import test from 'node:test';
import { captureInvestmentEnteredTerms } from '../../src/domain/accounts/investment/entered-terms';
import { isInvestmentTenure, INVESTMENT_TENURE_MAX_LENGTH } from '../../src/domain/accounts/investment/tenure';

const input = { name: ' Example Investment ', currency: 'INR', amount: '100000.25', startDate: '2028-02-29', tenure: '' };
const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });

test('Investment entered facts are immutable, currency-specific and not a valuation or opening plan', () => {
  const terms = captureInvestmentEnteredTerms(input);
  assert.deepEqual(terms, { name: 'Example Investment', currency: 'INR', amount: money(10000025), startDate: '2028-02-29', tenureMonths: null });
  assert.ok(Object.isFrozen(terms) && Object.isFrozen(terms.amount));
});

test('Investment amount respects exact minor units and the approved seven-digit envelope for all posting currencies', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    assert.deepEqual(captureInvestmentEnteredTerms({ ...input, currency, amount: '9999999.99' }).amount, money(999999999, currency));
    assert.deepEqual(captureInvestmentEnteredTerms({ ...input, currency, amount: '0.01' }).amount, money(1, currency));
    assert.deepEqual(captureInvestmentEnteredTerms({ ...input, currency, amount: '0.00' }).amount, money(0, currency));
  }
});

test('Missing, signed, partial or malformed Investment amounts are not interpreted as zero or rounded', () => {
  for (const amount of ['', '.', '0.', '-0', '-1', '+1', '1.001', '10000000', '00000000', '1e2', '1,000', ' 1', '1\n', '१२', null, 1]) {
    assert.throws(() => captureInvestmentEnteredTerms({ ...input, amount }));
  }
});

test('Investment tenure uses shared ASCII draft grammar with missing and explicit zero distinguished', () => {
  assert.equal(INVESTMENT_TENURE_MAX_LENGTH, 3);
  for (const [tenure, months] of [['', null], ['0', 0], ['000', 0], ['001', 1], ['36', 36], ['999', 999]] as const) {
    assert.equal(isInvestmentTenure(tenure), true);
    assert.equal(captureInvestmentEnteredTerms({ ...input, tenure }).tenureMonths, months);
  }
  for (const tenure of ['1000', '-1', '1.5', '+1', ' 1', '1\n', '1e2', '१२', null, 12]) {
    assert.equal(isInvestmentTenure(tenure), false);
    assert.throws(() => captureInvestmentEnteredTerms({ ...input, tenure }));
  }
});

test('Investment start date is a civil input fact, with no clock, maturity or past-only policy', () => {
  for (const startDate of ['1900-01-01', '2000-02-29', '2028-02-29', '9999-12-31']) {
    assert.equal(captureInvestmentEnteredTerms({ ...input, startDate, tenure: '999' }).startDate, startDate);
  }
  for (const startDate of ['', '1900-02-29', '2027-02-29', '2028-2-29', '0000-01-01', '2028-13-01', '2028-02-29T00:00:00Z', null]) {
    assert.throws(() => captureInvestmentEnteredTerms({ ...input, startDate }));
  }
});

test('Investment terms reject foreign fields, unsupported currencies and invalid names', () => {
  for (const patch of [{ currency: 'JPY' }, { currency: 'inr' }, { name: '' }, { name: 'x'.repeat(31) }, { name: 'bad\nname' },
    { balance: 0 }, { accountId: 'fake' }, { currentValue: '100' }, { maturityDate: '2029-02-28' }, { interestRate: '8' }]) {
    assert.throws(() => captureInvestmentEnteredTerms({ ...input, ...patch }));
  }
  const { tenure: _omitted, ...missing } = input;
  assert.throws(() => captureInvestmentEnteredTerms(missing));
  assert.throws(() => captureInvestmentEnteredTerms(null));
});
