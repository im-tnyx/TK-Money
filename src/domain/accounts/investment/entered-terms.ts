import { normalizeNewAccountName, requireAccountFields } from '../account-validation';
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
export function captureInvestmentEnteredTerms(input: unknown): InvestmentEnteredTerms {
  const raw = requireAccountFields(input, ['name', 'currency', 'amount', 'startDate', 'tenure']);
  const currency = raw.currency;
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported Investment currency');
  if (!isAccountAmountDraft(currency, raw.amount)) throw new RangeError('Invalid Investment amount input');
  if (!isInvestmentTenure(raw.tenure)) throw new TypeError('Invalid Investment tenure input');
  return Object.freeze({
    name: normalizeNewAccountName(raw.name),
    currency,
    amount: parseMoney(currency, raw.amount),
    startDate: validateEffectiveDate(raw.startDate),
    tenureMonths: raw.tenure === '' ? null : Number(raw.tenure),
  });
}
