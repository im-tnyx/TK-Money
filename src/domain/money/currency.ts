/** Financial posting precision; independent of display preferences. */
export const POSTING_CURRENCIES = Object.freeze({ INR: 2, USD: 2, EUR: 2, GBP: 2 } as const);
export type PostingCurrency = keyof typeof POSTING_CURRENCIES;

export function isPostingCurrency(value: unknown): value is PostingCurrency {
  return typeof value === 'string' && Object.hasOwn(POSTING_CURRENCIES, value);
}

export function postingPrecision(currency: unknown): number {
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported posting currency');
  return POSTING_CURRENCIES[currency];
}
