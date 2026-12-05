/** Display catalog only. Financial posting currencies require a separate domain contract. */
export const CURRENCY_CATALOG = [
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', minorDigits: 2 },
  { code: 'USD', name: 'US Dollar', symbol: '$', minorDigits: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', minorDigits: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', minorDigits: 2 },
] as const;
export type CurrencyCode = typeof CURRENCY_CATALOG[number]['code'];
export const MAX_SUB_CURRENCIES = 3;
export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return CURRENCY_CATALOG.some(({ code }) => code === value);
}
export function currencyInfo(code: CurrencyCode) {
  const info = CURRENCY_CATALOG.find((item) => item.code === code);
  if (!info) throw new Error('Unsupported display currency');
  return info;
}
