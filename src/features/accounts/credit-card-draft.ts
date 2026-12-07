import type { CurrencyCode } from '../../shared/currency/currency-catalog';

/** Day-of-month display choices only; no billing schedule, posting or calendar-date policy. */
export const CARD_DAY_LABELS = {
  billingDay: 'Billing Cycle Start Date',
  dueDay: 'Payment Due Date',
} as const;
export type CardDayField = keyof typeof CARD_DAY_LABELS;
export type CardDayPicker = Readonly<{ key: number; field: CardDayField }>;
export const CARD_MONTH_DAYS: readonly number[] = Array.from({ length: 31 }, (_, index) => index + 1);

export type CreditCardDraft = Readonly<{
  name: string;
  currency: CurrencyCode;
  availableLimit: string;
  creditLimit: string;
  billingDay: number;
  dueDay: number;
}>;

export function createCreditCardDraft(currency: CurrencyCode): CreditCardDraft {
  return { name: '', currency, availableLimit: '', creditLimit: '', billingDay: 1, dueDay: 15 };
}
export function changeCreditCardCurrency(draft: CreditCardDraft, currency: CurrencyCode): CreditCardDraft {
  return draft.currency === currency ? draft : { ...draft, currency, availableLimit: '', creditLimit: '' };
}
export function isCardDayField(value: unknown): value is CardDayField {
  return value === 'billingDay' || value === 'dueDay';
}
export function isCardMonthDay(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 31;
}
export function formatCardMonthDay(day: number): string {
  return String(day).padStart(2, '0');
}
