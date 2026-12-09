import { requireAccountFields } from '../account-validation';
import { validateEffectiveDate } from '../../ledger/financial-date';
import { createMoney, type Money } from '../../money/money';
import { projectBasicLoanSchedule, type BASIC_LOAN_CALCULATION_MODEL,
  type BasicLoanScheduledInstallment, type BasicLoanScheduleResult } from './basic-amortization';

export type BasicLoanStatementResult =
  Extract<BasicLoanScheduleResult, { status: 'unavailable' }> |
  Readonly<{ status: 'unavailable'; reason: 'before-start' }> |
  Readonly<{
    status: 'projected';
    basis: 'on-time-scheduled-payments';
    model: typeof BASIC_LOAN_CALCULATION_MODEL;
    asOf: string;
    startDate: string;
    firstEmiDate: string;
    originalPrincipal: Money;
    emiAmount: Money;
    annualRateText: string;
    installmentsThroughDate: readonly BasicLoanScheduledInstallment[];
    scheduledPrincipalThroughDate: Money;
    scheduledInterestThroughDate: Money;
    scheduledPaymentThroughDate: Money;
    projectedRemainingPrincipal: Money;
    nextScheduledInstallment: BasicLoanScheduledInstallment | null;
    totalInstallmentCount: number;
    remainingInstallmentCount: number;
    finalScheduledDate: string;
  }>;

/** Civil-date statement of the explicit Basic model, assuming installments
 * scheduled on or before asOf were paid on time. It is NOT payment evidence,
 * an accrued-interest calculation, a lender payoff quote or a ledger balance.
 * Rebuild the trusted schedule from terms, never accept caller-provided rows,
 * balances or payment facts. No implicit clock, fee or financial effect.
 */
export function projectBasicLoanStatement(input: unknown): BasicLoanStatementResult {
  const raw = requireAccountFields(input, ['scheduleInput', 'asOf']);
  const asOf = validateEffectiveDate(raw.asOf);
  const schedule = projectBasicLoanSchedule(raw.scheduleInput);
  if (schedule.status === 'unavailable') return schedule;
  if (asOf < schedule.startDate) return Object.freeze({ status: 'unavailable', reason: 'before-start' });

  const rows = schedule.installments.filter(row => row.dueDate <= asOf);
  const count = rows.length;
  const currency = schedule.originalPrincipal.currency;
  // All amounts are nonnegative, bounded by the verified full schedule totals.
  // BigInt preserves exact arithmetic at the statement boundary as well.
  let principal = 0n, interest = 0n, payment = 0n;
  for (const row of rows) {
    principal += BigInt(row.scheduledPrincipal.minorUnits);
    interest += BigInt(row.scheduledInterest.minorUnits);
    payment += BigInt(row.scheduledPayment.minorUnits);
  }
  const remaining = count === 0 ? schedule.originalPrincipal : rows[count - 1].closingPrincipal;
  if (principal + interest !== payment ||
      BigInt(schedule.originalPrincipal.minorUnits) - principal !== BigInt(remaining.minorUnits)) {
    throw new Error('Basic Loan statement does not reconcile');
  }
  return Object.freeze({
    status: 'projected', basis: 'on-time-scheduled-payments', model: schedule.model, asOf,
    startDate: schedule.startDate, firstEmiDate: schedule.firstEmiDate,
    originalPrincipal: schedule.originalPrincipal, emiAmount: schedule.emiAmount, annualRateText: schedule.annualRateText,
    installmentsThroughDate: Object.freeze(rows),
    scheduledPrincipalThroughDate: createMoney(currency, Number(principal)),
    scheduledInterestThroughDate: createMoney(currency, Number(interest)),
    scheduledPaymentThroughDate: createMoney(currency, Number(payment)),
    projectedRemainingPrincipal: remaining,
    nextScheduledInstallment: schedule.installments[count] ?? null,
    totalInstallmentCount: schedule.installments.length,
    remainingInstallmentCount: schedule.installments.length - count,
    finalScheduledDate: schedule.installments[schedule.installments.length - 1].dueDate,
  });
}
