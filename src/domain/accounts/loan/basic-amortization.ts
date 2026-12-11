import { requireAccountFields } from '../account-validation';
import { validateEffectiveDate } from '../../ledger/financial-date';
import { createMoney, validateMoney, type Money } from '../../money/money';

/** Explicit simulation convention, not an approved posting or receipt version. */
export const BASIC_LOAN_CALCULATION_MODEL = 'fixed-monthly-reducing-v1' as const;
export const MAX_BASIC_LOAN_INSTALLMENTS = 600;
const MAX_RATE_TEXT_LENGTH = 64;
const MAX_MONEY = BigInt(Number.MAX_SAFE_INTEGER);

export type BasicLoanScheduledInstallment = Readonly<{
  installment: number;
  dueDate: string;
  openingPrincipal: Money;
  scheduledPayment: Money;
  scheduledPrincipal: Money;
  scheduledInterest: Money;
  closingPrincipal: Money;
}>;

export type BasicLoanScheduleResult = Readonly<{
  status: 'unavailable';
  reason: 'unsupported-model' | 'missing-terms' | 'nonpositive-amount' | 'rate-precision-limit' |
    'unsupported-first-period' | 'non-amortizing-emi' | 'numeric-range' | 'date-range' | 'installment-limit';
}> | Readonly<{
  status: 'projected';
  model: typeof BASIC_LOAN_CALCULATION_MODEL;
  originalPrincipal: Money;
  emiAmount: Money;
  annualRateText: string;
  startDate: string;
  firstEmiDate: string;
  installments: readonly BasicLoanScheduledInstallment[];
  totalScheduledPrincipal: Money;
  totalScheduledInterest: Money;
  totalScheduledPayment: Money;
}>;

function unavailable(reason: Extract<BasicLoanScheduleResult, { status: 'unavailable' }>['reason']): BasicLoanScheduleResult {
  return Object.freeze({ status: 'unavailable', reason });
}

/** Gregorian civil month shift with the supplied anchor day, never a Date or
 * an elapsed-day approximation. Each installment shifts from the anchor. */
function monthlyDate(anchor: string, offset: number): string | null {
  const [year, month, day] = anchor.split('-').map(Number);
  const index = (year - 1) * 12 + month - 1 + offset;
  if (index < 0 || index >= 9999 * 12) return null;
  const y = Math.floor(index / 12) + 1, m = index % 12 + 1;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const length = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return validateEffectiveDate(String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' +
    String(Math.min(day, length)).padStart(2, '0'));
}

function exactMoney(input: unknown): Money {
  return validateMoney(requireAccountFields(input, ['currency', 'minorUnits']));
}

/** Pure, fully amortizing fixed nominal annual-rate monthly simulation.
 * Input explicitly selects this model. It never interprets an unknown quoted
 * rate, reads a clock, marks an installment paid, calculates fees, creates
 * financial events or writes a balance. Invalid shapes throw; unsupported
 * or incomplete calculation inputs return an explicit unavailable reason.
 * No truncated or partial schedule is returned as a successful projection.
 */
export function projectBasicLoanSchedule(input: unknown): BasicLoanScheduleResult {
  const raw = requireAccountFields(input, ['model', 'principal', 'emiAmount', 'annualRateText', 'startDate', 'firstEmiDate']);
  if (raw.model !== BASIC_LOAN_CALCULATION_MODEL) return unavailable('unsupported-model');
  const originalPrincipal = exactMoney(raw.principal);
  const emiAmount = raw.emiAmount === null ? null : exactMoney(raw.emiAmount);
  if (emiAmount !== null && originalPrincipal.currency !== emiAmount.currency) throw new Error('Loan currency mismatch');
  const startDate = validateEffectiveDate(raw.startDate), firstEmiDate = validateEffectiveDate(raw.firstEmiDate);
  const annualRateText = raw.annualRateText;
  if (annualRateText !== null && typeof annualRateText !== 'string') throw new TypeError('Invalid annual rate');
  if (typeof annualRateText === 'string') {
    if (annualRateText.length > MAX_RATE_TEXT_LENGTH) return unavailable('rate-precision-limit');
    if (/^[0-9]+(?:\.[0-9]+)?$/.exec(annualRateText)?.[0] !== annualRateText) throw new TypeError('Invalid annual rate');
  }
  if (emiAmount === null || annualRateText === null) return unavailable('missing-terms');
  if (originalPrincipal.minorUnits <= 0 || emiAmount.minorUnits <= 0) return unavailable('nonpositive-amount');

  // v1 treats a single next calendar month, clamped to its last day, as
  // the supported first full monthly period. Subsequent dates are anchored
  // to the original selected first EMI day. No daily or irregular stub accrual.
  const supportedFirst = monthlyDate(startDate, 1);
  if (supportedFirst === null) return unavailable('date-range');
  if (firstEmiDate !== supportedFirst) return unavailable('unsupported-first-period');

  const [whole, fraction = ''] = annualRateText.split('.');
  const numerator = BigInt(whole + fraction);
  const denominator = 1200n * (10n ** BigInt(fraction.length));
  const currency = originalPrincipal.currency;
  const amount = (value: bigint) => createMoney(currency, Number(value));
  const regularPayment = BigInt(emiAmount.minorUnits);
  let principal = BigInt(originalPrincipal.minorUnits), totalInterest = 0n, totalPayment = 0n;
  const installments: BasicLoanScheduledInstallment[] = [];
  for (let offset = 0; principal > 0n && offset < MAX_BASIC_LOAN_INSTALLMENTS; offset++) {
    const dueDate = monthlyDate(firstEmiDate, offset);
    if (dueDate === null) return unavailable('date-range');
    // Round exact nonnegative period interest half up to one minor unit.
    const interest = (2n * principal * numerator + denominator) / (2n * denominator);
    if (interest > MAX_MONEY) return unavailable('numeric-range');
    if (regularPayment <= interest) return unavailable('non-amortizing-emi');
    const repayment = regularPayment - interest > principal ? principal : regularPayment - interest;
    const payment = repayment + interest;
    const remaining = principal - repayment;
    totalInterest += interest;
    totalPayment += payment;
    if (totalInterest > MAX_MONEY || totalPayment > MAX_MONEY) return unavailable('numeric-range');
    installments.push(Object.freeze({ installment: offset + 1, dueDate,
      openingPrincipal: amount(principal), scheduledPayment: amount(payment),
      scheduledPrincipal: amount(repayment), scheduledInterest: amount(interest), closingPrincipal: amount(remaining) }));
    principal = remaining;
  }
  if (principal !== 0n) return unavailable('installment-limit');
  return Object.freeze({ status: 'projected', model: BASIC_LOAN_CALCULATION_MODEL,
    originalPrincipal, emiAmount, annualRateText, startDate, firstEmiDate,
    installments: Object.freeze(installments), totalScheduledPrincipal: originalPrincipal,
    totalScheduledInterest: amount(totalInterest), totalScheduledPayment: amount(totalPayment) });
}
