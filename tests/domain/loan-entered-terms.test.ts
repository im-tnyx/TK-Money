import assert from 'node:assert/strict';
import test from 'node:test';
import { captureLoanEnteredTerms } from '../../src/domain/accounts/loan/entered-terms';

const input = { name: ' Example Loan ', currency: 'INR', principal: '100000.25',
  emiAmount: '', fees: '', otherCharges: '', interestRate: '', startDate: '2027-01-10', firstEmiDate: '2028-02-29' };
const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });

test('Loan terms capture exact principal and civil date without a balance or ledger plan', () => {
  const terms = captureLoanEnteredTerms(input);
  assert.deepEqual(terms, { name: 'Example Loan', currency: 'INR', principal: money(10000025),
    emiAmount: null, fees: null, otherCharges: null, interestRateText: null, startDate: '2027-01-10', firstEmiDate: '2028-02-29' });
  assert.ok(Object.isFrozen(terms) && Object.isFrozen(terms.principal));
});

test('Explicit zeros are distinct from missing optional Loan terms', () => {
  const terms = captureLoanEnteredTerms({ ...input, principal: '0', emiAmount: '0', fees: '0.00', otherCharges: '0.00', interestRate: '0.000' });
  assert.deepEqual(terms.principal, money(0));
  assert.deepEqual(terms.emiAmount, money(0));
  assert.deepEqual(terms.fees, money(0));
  assert.deepEqual(terms.otherCharges, money(0));
  assert.equal(terms.interestRateText, '0.000');
});

test('Independent principal, EMI and fees keep exact minor units in every supported currency', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const terms = captureLoanEnteredTerms({ ...input, currency, principal: '9999999.99', emiAmount: '1234.56', fees: '0.01', otherCharges: '25.67', interestRate: '08.5000' });
    assert.deepEqual(terms.principal, money(999999999, currency));
    assert.deepEqual(terms.emiAmount, money(123456, currency));
    assert.deepEqual(terms.fees, money(1, currency));
    assert.deepEqual(terms.otherCharges, money(2567, currency));
    assert.equal(terms.interestRateText, '08.5000');
  }
});

test('Incomplete, negative, oversized or nondecimal loan monetary fields fail without rounding', () => {
  for (const field of ['principal', 'emiAmount', 'fees', 'otherCharges']) {
    for (const value of ['0.', '.', '-1', '1.001', '10000000', '1e2', '1,000', ' 1', '1\n', null, 1]) {
      assert.throws(() => captureLoanEnteredTerms({ ...input, [field]: value }));
    }
  }
  assert.throws(() => captureLoanEnteredTerms({ ...input, principal: '' }));
});

test('Loan rate is text-only and rejects malformed decimal text without assuming rate scale or period', () => {
  for (const value of ['.', '2.', '-1', '2%', '2e1', ' 2', '2\n', null, 8.5]) {
    assert.throws(() => captureLoanEnteredTerms({ ...input, interestRate: value }));
  }
  assert.equal(captureLoanEnteredTerms({ ...input, interestRate: '0.12345678901234567890' }).interestRateText, '0.12345678901234567890');
});

test('Loan entered terms reject undeclared financial facts, unsupported currency, names and dates', () => {
  for (const patch of [{ currency: 'JPY' }, { name: '' }, { name: 'x'.repeat(31) }, { firstEmiDate: '2027-02-29' },
    { firstEmiDate: '2028-2-29' }, { outstanding: '100' }, { balance: 0 }, { ratePeriod: 'annual' }, { accountId: 'fake' }]) {
    assert.throws(() => captureLoanEnteredTerms({ ...input, ...patch }));
  }
});

test('Loan start and EMI dates are separate civil facts; reversed or missing dates reject', () => {
  for (const startDate of ['', '2027-02-29', '2028-03-01', null, '2027-1-10']) {
    assert.throws(() => captureLoanEnteredTerms({ ...input, startDate }));
  }
  const { startDate: omitted, ...missing } = input;
  assert.throws(() => captureLoanEnteredTerms(missing));
  const checked = captureLoanEnteredTerms({ ...input, startDate: input.firstEmiDate, fees: '5.00', otherCharges: '10.00' });
  // Equal dates are entered facts, not admission of a supported accrual period.
  assert.equal(checked.startDate, checked.firstEmiDate);
  assert.deepEqual(checked.principal, money(10000025));
  assert.deepEqual(checked.fees, money(500));
  assert.deepEqual(checked.otherCharges, money(1000));
});
