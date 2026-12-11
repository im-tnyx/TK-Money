import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIC_LOAN_CALCULATION_MODEL, MAX_BASIC_LOAN_INSTALLMENTS, projectBasicLoanSchedule } from '../../src/domain/accounts/loan/basic-amortization';
import { projectBasicLoanStatement } from '../../src/domain/accounts/loan/basic-loan-statement';
import { captureLoanEnteredTerms } from '../../src/domain/accounts/loan/entered-terms';

const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });
const base = { model: BASIC_LOAN_CALCULATION_MODEL, principal: money(10000000), emiAmount: money(500000),
  annualRateText: '12', startDate: '2025-12-10', firstEmiDate: '2026-01-10' };

function projected(asOf: string, scheduleInput: unknown = base) {
  const result = projectBasicLoanStatement({ asOf, scheduleInput });
  assert.equal(result.status, 'projected');
  return result;
}

function summary(result: ReturnType<typeof projected>) {
  return [result.installmentsThroughDate.length, result.scheduledPrincipalThroughDate.minorUnits,
    result.scheduledInterestThroughDate.minorUnits, result.scheduledPaymentThroughDate.minorUnits,
    result.projectedRemainingPrincipal.minorUnits];
}

test('Historical Loan added one year later projects twelve installments with the exact principal and interest split', () => {
  const result = projected('2026-12-10');
  assert.equal(result.basis, 'on-time-scheduled-payments');
  assert.equal(result.model, BASIC_LOAN_CALCULATION_MODEL);
  assert.equal(result.asOf, '2026-12-10');
  assert.equal(result.startDate, base.startDate);
  assert.equal(result.firstEmiDate, base.firstEmiDate);
  assert.deepEqual(summary(result), [12, 5073001, 926999, 6000000, 4926999]);
  assert.equal(result.installmentsThroughDate[11].dueDate, result.asOf);
  assert.equal(result.nextScheduledInstallment?.installment, 13);
  assert.equal(result.nextScheduledInstallment?.dueDate, '2027-01-10');
  assert.equal(result.totalInstallmentCount, 23);
  assert.equal(result.remainingInstallmentCount, 11);
  assert.equal(result.finalScheduledDate, '2027-11-10');
});

test('As-of before origination is unavailable, not a zero or fabricated Loan liability', () => {
  assert.deepEqual(projectBasicLoanStatement({ scheduleInput: base, asOf: '2025-12-09' }),
    { status: 'unavailable', reason: 'before-start' });
  for (const date of [base.startDate, '2026-01-09']) {
    const result = projected(date);
    assert.deepEqual(summary(result), [0, 0, 0, 0, 10000000]);
    assert.equal(result.nextScheduledInstallment?.dueDate, base.firstEmiDate);
    assert.equal(result.remainingInstallmentCount, 23);
  }
});

test('Civil date cutoff includes the installment on the selected date and excludes the next one', () => {
  const before = projected('2026-12-09'), on = projected('2026-12-10'), after = projected('2026-12-11');
  assert.deepEqual(summary(before), [11, 4626734, 873266, 5500000, 5373266]);
  assert.deepEqual(summary(on), [12, 5073001, 926999, 6000000, 4926999]);
  assert.deepEqual(summary(after), summary(on));
  assert.equal(before.nextScheduledInstallment?.dueDate, '2026-12-10');
  assert.deepEqual(on.nextScheduledInstallment, after.nextScheduledInstallment);
});

test('Between scheduled dates no daily interest, actual payment, fee or overdue state is inferred', () => {
  const on = projected('2026-01-10'), middle = projected('2026-02-09');
  assert.deepEqual(summary(on), [1, 400000, 100000, 500000, 9600000]);
  assert.deepEqual(summary(middle), summary(on));
  for (const key of ['balance', 'outstanding', 'amountDue', 'principalPaid', 'interestPaid', 'actualPayments', 'accruedInterest', 'feesPaid']) {
    assert.equal(Object.hasOwn(middle, key), false);
  }
  for (const row of middle.installmentsThroughDate) {
    assert.equal(Object.hasOwn(row, 'paid'), false);
    assert.equal(Object.hasOwn(row, 'status'), false);
  }
});

test('Final partial installment and dates after the last installment show projected completion only', () => {
  const before = projected('2027-11-09'), on = projected('2027-11-10'), later = projected('2028-01-01');
  assert.equal(before.projectedRemainingPrincipal.minorUnits, 211365);
  assert.equal(before.remainingInstallmentCount, 1);
  assert.equal(before.nextScheduledInstallment?.scheduledPayment.minorUnits, 213479);
  for (const result of [on, later]) {
    assert.deepEqual(summary(result), [23, 10000000, 1213479, 11213479, 0]);
    assert.equal(result.nextScheduledInstallment, null);
    assert.equal(result.remainingInstallmentCount, 0);
    assert.equal(result.basis, 'on-time-scheduled-payments');
    assert.equal(Object.hasOwn(result, 'closed'), false);
  }
});

test('Leap and short-month dates reuse the amortization anchor without calendar drift', () => {
  const scheduleInput = { ...base, principal: money(500), emiAmount: money(100), annualRateText: '0',
    startDate: '2023-12-31', firstEmiDate: '2024-01-31' };
  const before = projected('2024-02-28', scheduleInput), leap = projected('2024-02-29', scheduleInput);
  assert.equal(before.installmentsThroughDate.length, 1);
  assert.equal(before.nextScheduledInstallment?.dueDate, '2024-02-29');
  assert.deepEqual(leap.installmentsThroughDate.map(row => row.dueDate), ['2024-01-31', '2024-02-29']);
  assert.deepEqual(summary(leap), [2, 200, 0, 200, 300]);
  assert.equal(leap.nextScheduledInstallment?.dueDate, '2024-03-31');
});

test('Every prefix reconciles to the same complete schedule in each supported currency', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const scheduleInput = { ...base, principal: money(10000000, currency), emiAmount: money(500000, currency) };
    const schedule = projectBasicLoanSchedule(scheduleInput);
    assert.equal(schedule.status, 'projected');
    let principal = 0, interest = 0, payment = 0;
    for (const [index, row] of schedule.installments.entries()) {
      principal += row.scheduledPrincipal.minorUnits;
      interest += row.scheduledInterest.minorUnits;
      payment += row.scheduledPayment.minorUnits;
      const result = projected(row.dueDate, scheduleInput);
      assert.deepEqual(result.installmentsThroughDate, schedule.installments.slice(0, index + 1));
      assert.deepEqual(result.nextScheduledInstallment, schedule.installments[index + 1] ?? null);
      assert.deepEqual(result.scheduledPrincipalThroughDate, money(principal, currency));
      assert.deepEqual(result.scheduledInterestThroughDate, money(interest, currency));
      assert.deepEqual(result.scheduledPaymentThroughDate, money(payment, currency));
      assert.deepEqual(result.projectedRemainingPrincipal, money(10000000 - principal, currency));
      assert.equal(principal + interest, payment);
    }
  }
});

test('All unsupported or incomplete schedule reasons propagate without a partial statement', () => {
  const cases = [
    [{ model: 'flat' }, 'unsupported-model'],
    [{ annualRateText: null }, 'missing-terms'],
    [{ emiAmount: null }, 'missing-terms'],
    [{ emiAmount: money(0) }, 'nonpositive-amount'],
    [{ annualRateText: '0.' + '1'.repeat(63) }, 'rate-precision-limit'],
    [{ firstEmiDate: '2026-01-11' }, 'unsupported-first-period'],
    [{ emiAmount: money(100000) }, 'non-amortizing-emi'],
    [{ principal: money(Number.MAX_SAFE_INTEGER), emiAmount: money(Number.MAX_SAFE_INTEGER), annualRateText: '2400' }, 'numeric-range'],
    [{ startDate: '9999-12-10', firstEmiDate: '9999-12-10' }, 'date-range'],
    [{ principal: money(MAX_BASIC_LOAN_INSTALLMENTS + 1), emiAmount: money(1), annualRateText: '0' }, 'installment-limit'],
  ] as const;
  for (const [patch, reason] of cases) {
    const result = projectBasicLoanStatement({ scheduleInput: { ...base, ...patch }, asOf: '2026-12-10' });
    assert.deepEqual(result, { status: 'unavailable', reason });
    assert.ok(Object.isFrozen(result));
  }
});

test('Malformed statement input and caller-supplied schedule, payment facts or outstanding are rejected', () => {
  const schedule = projectBasicLoanSchedule(base);
  for (const input of [null, [], { scheduleInput: base }, { scheduleInput: schedule, asOf: '2026-12-10' },
    { scheduleInput: base, asOf: '2026-12-10', paidThrough: '2026-12-10' },
    { scheduleInput: { ...base, installments: [] }, asOf: '2026-12-10' },
    { scheduleInput: { ...base, outstanding: money(1) }, asOf: '2026-12-10' },
    { scheduleInput: { ...base, emiAmount: money(1, 'USD') }, asOf: '2026-12-10' }]) {
    assert.throws(() => projectBasicLoanStatement(input));
  }
  for (const asOf of ['2026-02-29', '2026-2-10', '2026-12-10T00:00:00Z', '', null, new Date()]) {
    assert.throws(() => projectBasicLoanStatement({ scheduleInput: base, asOf }));
  }
});

test('Statement is immutable and detached from mutable input, and identical terms give identical results', () => {
  const scheduleInput = { ...base, principal: money(10000000), emiAmount: money(500000) };
  const result = projected('2026-12-10', scheduleInput);
  const expected = projected('2026-12-10');
  scheduleInput.principal.minorUnits = 1;
  scheduleInput.emiAmount.minorUnits = 1;
  assert.deepEqual(result, expected);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.originalPrincipal) && Object.isFrozen(result.emiAmount));
  assert.ok(Object.isFrozen(result.installmentsThroughDate) && result.installmentsThroughDate.every(Object.isFrozen));
  for (const amount of [result.scheduledPrincipalThroughDate, result.scheduledInterestThroughDate,
    result.scheduledPaymentThroughDate, result.projectedRemainingPrincipal, result.nextScheduledInstallment?.scheduledPayment]) {
    assert.ok(amount && Object.isFrozen(amount));
  }
});

test('The complete maximum-horizon schedule and the final prefix stay bounded and exact', () => {
  const scheduleInput = { ...base, principal: money(MAX_BASIC_LOAN_INSTALLMENTS), emiAmount: money(1), annualRateText: '0' };
  const prefix = projected('2075-12-09', scheduleInput), final = projected('2075-12-10', scheduleInput);
  assert.deepEqual(summary(prefix), [599, 599, 0, 599, 1]);
  assert.equal(prefix.nextScheduledInstallment?.dueDate, '2075-12-10');
  assert.deepEqual(summary(final), [600, 600, 0, 600, 0]);
  assert.equal(final.nextScheduledInstallment, null);
});

test('Origination fees and other charges remain separate entered terms, never schedule payments', () => {
  const terms = captureLoanEnteredTerms({ name: 'Basic fixture', currency: 'INR', principal: '100000', emiAmount: '5000',
    fees: '1000', otherCharges: '500', interestRate: '12', startDate: base.startDate, firstEmiDate: base.firstEmiDate });
  const result = projected('2026-12-10', { model: BASIC_LOAN_CALCULATION_MODEL, principal: terms.principal,
    emiAmount: terms.emiAmount, annualRateText: terms.interestRateText, startDate: terms.startDate, firstEmiDate: terms.firstEmiDate });
  assert.deepEqual(result, projected('2026-12-10'));
  assert.equal(terms.fees?.minorUnits, 100000);
  assert.equal(terms.otherCharges?.minorUnits, 50000);
  assert.equal(Object.hasOwn(result, 'charges'), false);
});
