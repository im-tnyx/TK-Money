import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { parseCalendarDate } from './calendar-date-draft';

/** Investment preview metadata only, not a financial holding or maturity contract. */
export const INVESTMENT_TENURE_MAX_LENGTH = 3;
export type InvestmentDraft = Readonly<{
  name: string;
  currency: CurrencyCode;
  amount: string;
  startDate: string;
  tenure: string;
}>;

export function createInvestmentDraft(currency: CurrencyCode, today: string): InvestmentDraft | null {
  if (!parseCalendarDate(today)) return null;
  return { name: '', currency, amount: '', startDate: today, tenure: '' };
}

export function changeInvestmentCurrency(draft: InvestmentDraft, currency: CurrencyCode): InvestmentDraft {
  return draft.currency === currency ? draft : { ...draft, currency, amount: '' };
}

/** Optional raw month input. No financial minimum, maturity calculation or interpretation. */
export function isInvestmentTenure(value: string): boolean {
  return typeof value === 'string' && value.length <= INVESTMENT_TENURE_MAX_LENGTH && !/[^0-9]/.test(value);
}
