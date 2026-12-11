import { normalizeAccountName, normalizeNewAccountName, requireAccountFields } from '../account-validation';
import { isAccountAmountDraft } from '../../money/amount-policy';
import { isPostingCurrency, type PostingCurrency } from '../../money/currency';
import type { Money } from '../../money/money';
import { parseMoney } from '../../money/parser';
import { validateEffectiveDate } from '../../ledger/financial-date';

/** Entered borrowed-loan terms only. Not an account creation command,
 * outstanding balance, disbursement, fee posting or amortization contract. */
export type LoanEnteredTerms = Readonly<{
  name: string;
  currency: PostingCurrency;
  principal: Money;
  emiAmount: Money | null;
  fees: Money | null;
  otherCharges: Money | null;
  /** Exact entered decimal percentage text; no rate period or calculation implied. */
  interestRateText: string | null;
  startDate: string;
  firstEmiDate: string;
}>;

function money(currency: PostingCurrency, input: unknown, newAdmission: boolean): Money {
  if (newAdmission && !isAccountAmountDraft(currency, input)) throw new RangeError('Invalid Loan amount input');
  return parseMoney(currency, input);
}
function optionalMoney(currency: PostingCurrency, input: unknown, newAdmission: boolean): Money | null {
  return input === '' ? null : money(currency, input, newAdmission);
}
function rateText(input: unknown): string | null {
  if (input === '') return null;
  if (typeof input !== 'string' || /^[0-9]+(?:\.[0-9]+)?$/.exec(input)?.[0] !== input) {
    throw new TypeError('Invalid Loan rate text');
  }
  // Preserve original text and precision. Annual/monthly interpretation,
  // admissible magnitude/scale and rounding require a separate approval.
  return input;
}

/** Admission of the existing UI input envelope, not financial Save admission.
 * Loan Amount must be entered; zero is a syntactically valid input under
 * the existing nonnegative amount policy, not proof of a valid loan.
 * Missing EMI/fees/charges/rate remain null, independently of explicit zero.
 * No principal-to-debt inference, interest multiplication or event plan. */
function capture(input: unknown, newAdmission: boolean): LoanEnteredTerms {
  const raw = requireAccountFields(input, ['name', 'currency', 'principal', 'emiAmount', 'fees', 'otherCharges', 'interestRate', 'startDate', 'firstEmiDate']);
  const currency = raw.currency;
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported Loan currency');
  const startDate = validateEffectiveDate(raw.startDate), firstEmiDate = validateEffectiveDate(raw.firstEmiDate);
  if (firstEmiDate < startDate) throw new RangeError('First EMI date precedes Loan start date');
  return Object.freeze({
    name: newAdmission ? normalizeNewAccountName(raw.name) : normalizeAccountName(raw.name), currency,
    principal: money(currency, raw.principal, newAdmission),
    emiAmount: optionalMoney(currency, raw.emiAmount, newAdmission),
    fees: optionalMoney(currency, raw.fees, newAdmission),
    otherCharges: optionalMoney(currency, raw.otherCharges, newAdmission),
    interestRateText: rateText(raw.interestRate),
    startDate, firstEmiDate,
  });
}

export function captureLoanEnteredTerms(input: unknown): LoanEnteredTerms {
  return capture(input, true);
}

/** Retained structural decoding only, never new form/Save admission.
 * The versioned codec separately constrains its historical currency/precision
 * and calculation model; current UI name and amount caps must not alter replay. */
export function captureRetainedLoanEnteredTerms(input: unknown): LoanEnteredTerms {
  return capture(input, false);
}
