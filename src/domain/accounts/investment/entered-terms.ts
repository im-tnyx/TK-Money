import { normalizeAccountName, normalizeNewAccountName, requireAccountFields } from '../account-validation';
import { validateEffectiveDate } from '../../ledger/financial-date';
import { isAccountAmountDraft } from '../../money/amount-policy';
import { isPostingCurrency, type PostingCurrency } from '../../money/currency';
import type { Money } from '../../money/money';
import { parseMoney } from '../../money/parser';
import { isInvestmentTenure } from './tenure';

/** Entered facts only. The amount is not an approved opening balance,
 * acquisition cost, current market value, return or cash flow. */
export type InvestmentEnteredTerms = Readonly<{
  name: string;
  currency: PostingCurrency;
  amount: Money;
  startDate: string;
  tenureMonths: number | null;
}>;

/** Pure input admission, not financial Save admission. Explicit zero and
 * future civil dates remain syntactically valid, without authorizing them
 * as funded positions. Missing tenure is distinct from explicit zero. */
function capture(input: unknown, newAdmission: boolean): InvestmentEnteredTerms {
  const raw = requireAccountFields(input, ['name', 'currency', 'amount', 'startDate', 'tenure']);
  const currency = raw.currency;
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported Investment currency');
  if (newAdmission && !isAccountAmountDraft(currency, raw.amount)) throw new RangeError('Invalid Investment amount input');
  // Retained v1 tenure grammar is fixed, independent of future UI limits.
  const tenure = raw.tenure;
  if (typeof tenure !== 'string' || (newAdmission ? !isInvestmentTenure(tenure) : tenure.length > 3 || /[^0-9]/.test(tenure))) {
    throw new TypeError('Invalid Investment tenure input');
  }
  return Object.freeze({
    name: newAdmission ? normalizeNewAccountName(raw.name) : normalizeAccountName(raw.name),
    currency,
    amount: parseMoney(currency, raw.amount),
    startDate: validateEffectiveDate(raw.startDate),
    tenureMonths: tenure === '' ? null : Number(tenure),
  });
}

export function captureInvestmentEnteredTerms(input: unknown): InvestmentEnteredTerms {
  return capture(input, true);
}

/** Retained structural reconstruction only. Never use to admit a new
 * editor or write. The versioned codec fixes the historical currency
 * and precision envelope; current product name/amount caps do not apply. */
export function captureRetainedInvestmentEnteredTerms(input: unknown): InvestmentEnteredTerms {
  return capture(input, false);
}
