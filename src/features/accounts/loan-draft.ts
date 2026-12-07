import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { parseCalendarDate } from './calendar-date-draft';

/** Borrowed-only UI draft, with no direction option, calculation or financial record. */
export const LOAN_MONEY_FIELDS = ['principal', 'emiAmount', 'fees'] as const;
export type LoanMoneyField = typeof LOAN_MONEY_FIELDS[number];
export type LoanDraft = Readonly<{
  name: string;
  currency: CurrencyCode;
  principal: string;
  emiAmount: string;
  fees: string;
  interestRate: string;
  firstEmiDate: string;
  moreDetailsOpen: boolean;
}>;

export function createLoanDraft(currency: CurrencyCode, today: string): LoanDraft | null {
  if (!parseCalendarDate(today)) return null;
  return { name: '', currency, principal: '', emiAmount: '', fees: '', interestRate: '', firstEmiDate: today, moreDetailsOpen: false };
}

export function changeLoanCurrency(draft: LoanDraft, currency: CurrencyCode): LoanDraft {
  return draft.currency === currency ? draft : { ...draft, currency, principal: '', emiAmount: '', fees: '' };
}

export function isLoanMoneyField(value: unknown): value is LoanMoneyField {
  return LOAN_MONEY_FIELDS.some((field) => field === value);
}
