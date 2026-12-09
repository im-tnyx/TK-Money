import { normalizeNewAccountName, requireAccountFields } from '../account-validation';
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

function money(currency: PostingCurrency, input: unknown): Money {
  if (!isAccountAmountDraft(currency, input)) throw new RangeError('Invalid Loan amount input');
  return parseMoney(currency, input);
}
function optionalMoney(currency: PostingCurrency, input: unknown): Money | null {
  return input === '' ? null : money(currency, input);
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
export function captureLoanEnteredTerms(input: unknown): LoanEnteredTerms {
  const raw = requireAccountFields(input, ['name', 'currency', 'principal', 'emiAmount', 'fees', 'otherCharges', 'interestRate', 'startDate', 'firstEmiDate']);
  const currency = raw.currency;
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported Loan currency');
  const startDate = validateEffectiveDate(raw.startDate), firstEmiDate = validateEffectiveDate(raw.firstEmiDate);
  if (firstEmiDate < startDate) throw new RangeError('First EMI date precedes Loan start date');
  return Object.freeze({
    name: normalizeNewAccountName(raw.name), currency,
    principal: money(currency, raw.principal),
    emiAmount: optionalMoney(currency, raw.emiAmount),
    fees: optionalMoney(currency, raw.fees),
    otherCharges: optionalMoney(currency, raw.otherCharges),
    interestRateText: rateText(raw.interestRate),
    startDate, firstEmiDate,
  });
}
