import { currencyInfo, type CurrencyCode } from './currency-catalog';
import { resolveNumberGrouping, type CurrencyDisplayPreferences } from './currency-preference';

export const CURRENCY_PREVIEW_AMOUNT = 1;
export const REFERENCE_RATE_DISPLAY_DIGITS = { min: 2, max: 8 } as const;
/** Synthetic UI samples only. Never use for ledger storage, valuation or accounting arithmetic. */
export function formatCurrencyPreview(code: CurrencyCode, display: CurrencyDisplayPreferences, amount = CURRENCY_PREVIEW_AMOUNT): string {
  const digits = display.decimalDigits === 'currency' ? currencyInfo(code).minorDigits : display.decimalDigits;
  return formatDisplayAmount(code, display, amount, digits, digits);
}

/** Reference quote precision is independent of monetary display decimals. Display only. */
export function formatCurrencyReferencePreview(code: CurrencyCode, display: CurrencyDisplayPreferences, rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('Invalid reference quote');
  return formatDisplayAmount(code, display, rate, REFERENCE_RATE_DISPLAY_DIGITS.min, REFERENCE_RATE_DISPLAY_DIGITS.max);
}

/** ISO-labelled one-unit reference row. No symbol ambiguity or ledger conversion. */
export function formatCurrencyReferenceRow(base: CurrencyCode, quote: CurrencyCode, mainDisplay: CurrencyDisplayPreferences, rate: number | null, loading = false): string {
  const left = base + ' 1.00';
  if (rate === null) return left + ' → ' + quote + (loading ? ' …' : ' —');
  return left + ' = ' + quote + ' ' + formatCurrencyReferencePreview(quote, { ...mainDisplay, position: 'none' }, rate);
}

function formatDisplayAmount(code: CurrencyCode, display: CurrencyDisplayPreferences, amount: number, minDigits: number, maxDigits: number): string {
  if (!Number.isFinite(amount)) throw new Error('Invalid preview amount');
  const { symbol } = currencyInfo(code);
  const grouping = resolveNumberGrouping(code, display.grouping);
  const magnitude = new Intl.NumberFormat(grouping === 'indian' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: minDigits, maximumFractionDigits: maxDigits, useGrouping: grouping !== 'none',
  }).format(Math.abs(amount));
  const sign = amount < 0 ? '-' : '';
  if (display.position === 'front') return sign + symbol + magnitude;
  if (display.position === 'end') return sign + magnitude + ' ' + symbol;
  return sign + magnitude;
}
