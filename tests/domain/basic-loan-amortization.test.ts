import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIC_LOAN_CALCULATION_MODEL, MAX_BASIC_LOAN_INSTALLMENTS, projectBasicLoanSchedule } from '../../src/domain/accounts/loan/basic-amortization';
import { captureLoanEnteredTerms } from '../../src/domain/accounts/loan/entered-terms';

const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });
const base = { model: BASIC_LOAN_CALCULATION_MODEL, principal: money(10000000), emiAmount: money(500000),
  annualRateText: '12', startDate: '2025-12-10', firstEmiDate: '2026-01-10' };

function projected(input: unknown = base) {
  const result = projectBasicLoanSchedule(input);
  assert.equal(result.status, 'projected');
  return result;
}

function rowValues(row: ReturnType<typeof projected>['installments'][number]) {
  return [row.openingPrincipal.minorUnits, row.scheduledPayment.minorUnits, row.scheduledInterest.minorUnits,
    row.scheduledPrincipal.minorUnits, row.closingPrincipal.minorUnits];
}

test('Known INR reducing balance fixture reconciles twelve installments and final capped payment exactly', () => {
  const result = projected(), rows = result.installments;
  assert.equal(rows.length, 23);
  assert.deepEqual(rows.slice(0, 3).map(rowValues), [
    [10000000, 500000, 100000, 400000, 9600000],
    [9600000, 500000, 96000, 404000, 9196000],
    [9196000, 500000, 91960, 408040, 8787960],
  ]);
  assert.deepEqual(rowValues(rows[11]), [5373266, 500000, 53733, 446267, 4926999]);
  assert.equal(rows[11].dueDate, '2026-12-10');
  assert.equal(rows.slice(0, 12).reduce((sum, row) => sum + row.scheduledPrincipal.minorUnits, 0), 5073001);
  assert.equal(rows.slice(0, 12).reduce((sum, row) => sum + row.scheduledInterest.minorUnits, 0), 926999);
  assert.deepEqual(rowValues(rows[22]), [211365, 213479, 2114, 211365, 0]);
  assert.equal(result.totalScheduledInterest.minorUnits, 1213479);
  assert.equal(result.totalScheduledPayment.minorUnits, 11213479);
  assert.equal(result.totalScheduledPrincipal.minorUnits, 10000000);
});

test('Every installment and cumulative total reconcile exactly across supported currencies', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const result = projected({ ...base, principal: money(10000000, currency), emiAmount: money(500000, currency) });
    let balance = result.originalPrincipal.minorUnits, paid = 0, interest = 0, principal = 0;
    for (const [index, row] of result.installments.entries()) {
      assert.equal(row.installment, index + 1);
      assert.equal(row.openingPrincipal.minorUnits, balance);
      assert.equal(row.scheduledPayment.minorUnits, row.scheduledPrincipal.minorUnits + row.scheduledInterest.minorUnits);
      assert.ok(row.scheduledPrincipal.minorUnits > 0 && row.scheduledPayment.minorUnits <= 500000);
      balance -= row.scheduledPrincipal.minorUnits;
      assert.equal(row.closingPrincipal.minorUnits, balance);
      for (const amount of [row.openingPrincipal, row.scheduledPayment, row.scheduledPrincipal, row.scheduledInterest, row.closingPrincipal]) {
        assert.equal(amount.currency, currency); assert.ok(Number.isSafeInteger(amount.minorUnits) && Object.isFrozen(amount));
      }
      paid += row.scheduledPayment.minorUnits; interest += row.scheduledInterest.minorUnits; principal += row.scheduledPrincipal.minorUnits;
    }
    assert.equal(balance, 0);
    assert.deepEqual([paid, interest, principal], [11213479, 1213479, 10000000]);
    assert.deepEqual(result.totalScheduledPayment, money(paid, currency));
  }
});

test('Explicit zero interest supports final partial EMI without inventing missing rate', () => {
  const result = projected({ ...base, principal: money(1000), emiAmount: money(333), annualRateText: '0.000' });
  assert.deepEqual(result.installments.map(row => row.scheduledPayment.minorUnits), [333, 333, 333, 1]);
  assert.equal(result.totalScheduledInterest.minorUnits, 0);
  assert.equal(result.totalScheduledPayment.minorUnits, 1000);
  assert.deepEqual(projectBasicLoanSchedule({ ...base, annualRateText: null }), { status: 'unavailable', reason: 'missing-terms' });
  assert.deepEqual(projectBasicLoanSchedule({ ...base, emiAmount: null }), { status: 'unavailable', reason: 'missing-terms' });
});

test('Half-up exact interest rounding applies at each period, including half-minor-unit ties', () => {
  const result = projected({ ...base, principal: money(100), emiAmount: money(33), annualRateText: '6' });
  assert.deepEqual(result.installments.map(rowValues), [[100, 33, 1, 32, 68], [68, 33, 0, 33, 35],
    [35, 33, 0, 33, 2], [2, 2, 0, 2, 0]]);
  assert.equal(result.totalScheduledInterest.minorUnits, 1);
  const belowTie = projected({ ...base, principal: money(100), emiAmount: money(100), annualRateText: '5.99999999999999999999' });
  assert.equal(belowTie.totalScheduledInterest.minorUnits, 0);
});

test('Equivalent exact rates have identical money projections but retain their quoted text', () => {
  const ordinary = projected(), precise = projected({ ...base, annualRateText: '012.0000000000000000000000000' });
  assert.deepEqual(ordinary.installments, precise.installments);
  assert.equal(precise.annualRateText, '012.0000000000000000000000000');
  assert.deepEqual(projectBasicLoanSchedule({ ...base, annualRateText: '0.' + '1'.repeat(63) }),
    { status: 'unavailable', reason: 'rate-precision-limit' });
});

test('First EMI anchor clamps short months and restores its original day without drift', () => {
  const result = projected({ ...base, principal: money(500), emiAmount: money(100), annualRateText: '0',
    startDate: '2023-12-31', firstEmiDate: '2024-01-31' });
  assert.deepEqual(result.installments.map(row => row.dueDate), ['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30', '2024-05-31']);
  const nonLeap = projected({ ...base, principal: money(300), emiAmount: money(100), annualRateText: '0',
    startDate: '2025-01-31', firstEmiDate: '2025-02-28' });
  assert.deepEqual(nonLeap.installments.map(row => row.dueDate), ['2025-02-28', '2025-03-28', '2025-04-28']);
});

test('Irregular first periods, equal dates and reversed dates are not approximated', () => {
  for (const firstEmiDate of ['2025-11-10', '2025-12-10', '2026-01-09', '2026-01-11', '2026-02-10']) {
    assert.deepEqual(projectBasicLoanSchedule({ ...base, firstEmiDate }), { status: 'unavailable', reason: 'unsupported-first-period' });
  }
});

test('Unsupported model and non-amortizing EMI fail without partial schedule or debt inference', () => {
  for (const model of ['flat', 'floating', null, 'unknown']) {
    assert.deepEqual(projectBasicLoanSchedule({ ...base, model }), { status: 'unavailable', reason: 'unsupported-model' });
  }
  for (const emiAmount of [money(99999), money(100000)]) {
    assert.deepEqual(projectBasicLoanSchedule({ ...base, emiAmount }), { status: 'unavailable', reason: 'non-amortizing-emi' });
  }
  for (const patch of [{ principal: money(0) }, { principal: money(-1) }, { emiAmount: money(0) }, { emiAmount: money(-1) }]) {
    assert.deepEqual(projectBasicLoanSchedule({ ...base, ...patch }), { status: 'unavailable', reason: 'nonpositive-amount' });
  }
});

test('Bounded full schedule accepts exact installment limit and rejects a longer result', () => {
  const input = { ...base, emiAmount: money(1), annualRateText: '0' };
  assert.equal(projected({ ...input, principal: money(MAX_BASIC_LOAN_INSTALLMENTS) }).installments.length, MAX_BASIC_LOAN_INSTALLMENTS);
  assert.deepEqual(projectBasicLoanSchedule({ ...input, principal: money(MAX_BASIC_LOAN_INSTALLMENTS + 1) }),
    { status: 'unavailable', reason: 'installment-limit' });
});

test('Unrepresentable future civil dates fail, while a final installment in year 9999 is valid', () => {
  const input = { ...base, startDate: '9999-11-30', firstEmiDate: '9999-12-30', annualRateText: '0', emiAmount: money(1) };
  assert.equal(projected({ ...input, principal: money(1) }).installments[0].dueDate, '9999-12-30');
  assert.deepEqual(projectBasicLoanSchedule({ ...input, principal: money(2) }), { status: 'unavailable', reason: 'date-range' });
  assert.deepEqual(projectBasicLoanSchedule({ ...input, startDate: '9999-12-30' }), { status: 'unavailable', reason: 'date-range' });
});

test('BigInt guards reject interest or cumulative payment overflow before Number conversion', () => {
  const maximum = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(projectBasicLoanSchedule({ ...base, principal: money(maximum), emiAmount: money(maximum), annualRateText: '2400' }),
    { status: 'unavailable', reason: 'numeric-range' });
  assert.deepEqual(projectBasicLoanSchedule({ ...base, principal: money(maximum), emiAmount: money(maximum), annualRateText: '12' }),
    { status: 'unavailable', reason: 'numeric-range' });
  assert.equal(projected({ ...base, principal: money(maximum), emiAmount: money(maximum), annualRateText: '0' }).totalScheduledPayment.minorUnits, maximum);
});

test('Malformed records, money, dates, rate text, and cross-currency inputs fail at the boundary', () => {
  for (const patch of [{ principal: { ...money(1), balance: 1 } }, { principal: money(1.5) },
    { emiAmount: money(1, 'USD') }, { startDate: '2025-02-29' }, { firstEmiDate: '2026-1-10' },
    { annualRateText: '12%' }, { annualRateText: '12\n' }, { annualRateText: '-1' }, { annualRateText: '' },
    { annualRateText: 12 }, { principal: null }, { charges: money(1) }]) {
    assert.throws(() => projectBasicLoanSchedule({ ...base, ...patch }));
  }
});

test('Entered original terms are compatible only via explicit model selection; fees remain outside schedule', () => {
  const terms = captureLoanEnteredTerms({ name: 'Basic fixture', currency: 'INR', principal: '100000', emiAmount: '5000',
    fees: '1000', otherCharges: '500', interestRate: '12', startDate: base.startDate, firstEmiDate: base.firstEmiDate });
  const result = projected({ model: BASIC_LOAN_CALCULATION_MODEL, principal: terms.principal,
    emiAmount: terms.emiAmount, annualRateText: terms.interestRateText, startDate: terms.startDate, firstEmiDate: terms.firstEmiDate });
  assert.deepEqual(result, projected());
  assert.equal(terms.fees?.minorUnits, 100000);
  assert.equal(terms.otherCharges?.minorUnits, 50000);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.installments) && result.installments.every(Object.isFrozen));
  assert.equal(Object.hasOwn(result, 'balance'), false);
  assert.equal(Object.hasOwn(result.installments[0], 'paid'), false);
});
