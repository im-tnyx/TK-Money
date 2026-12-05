import { currencyInfo, type CurrencyCode } from './currency-catalog';
import { resolveNumberGrouping, type CurrencyDisplayPreferences } from './currency-preference';

export const CURRENCY_PREVIEW_AMOUNT = 1;
/** Synthetic UI samples only. Never use for ledger storage, valuation or accounting arithmetic. */
export function formatCurrencyPreview(code: CurrencyCode, display: CurrencyDisplayPreferences, amount = CURRENCY_PREVIEW_AMOUNT): string {
  if (!Number.isFinite(amount)) throw new Error('Invalid preview amount');
  const { symbol, minorDigits } = currencyInfo(code);
  const digits = display.decimalDigits === 'currency' ? minorDigits : display.decimalDigits;
  const grouping = resolveNumberGrouping(code, display.grouping);
  const magnitude = new Intl.NumberFormat(grouping === 'indian' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: grouping !== 'none',
  }).format(Math.abs(amount));
  const sign = amount < 0 ? '-' : '';
  if (display.position === 'front') return sign + symbol + magnitude;
  if (display.position === 'end') return sign + magnitude + ' ' + symbol;
  return sign + magnitude;
}
