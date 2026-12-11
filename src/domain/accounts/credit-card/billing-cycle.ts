import { validateEffectiveDate } from '../../ledger/financial-date';

export type BillingCycleWindow = Readonly<{ start: string; end: string }>;

/** Configured civil-day cycle only, not an issuer statement or due-date prediction.
 * Closing day is inclusive. Clamp each short month independently. */
export function creditCardBillingCycle(date: string, billingDay: number): BillingCycleWindow | null {
  validateEffectiveDate(date);
  if (!Number.isInteger(billingDay) || billingDay < 1 || billingDay > 31) throw new RangeError('Invalid billing day');
  const [year, month, day] = date.split('-').map(Number);
  function parts(index: number) {
    const y = Math.floor(index / 12) + 1, m = index % 12 + 1;
    if (index < 0 || y > 9999) return null;
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    return { year: y, month: m, days, closing: Math.min(billingDay, days) };
  }
  const encode = (y: number, m: number, d: number) => String(y).padStart(4, '0') + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const index = (year - 1) * 12 + month - 1;
  const present = parts(index)!;
  const closeIndex = day <= present.closing ? index : index + 1;
  const close = parts(closeIndex), previous = parts(closeIndex - 1);
  if (!close || !previous) return null;
  const start = previous.closing === previous.days
    ? encode(close.year, close.month, 1)
    : encode(previous.year, previous.month, previous.closing + 1);
  return Object.freeze({ start, end: encode(close.year, close.month, close.closing) });
}
