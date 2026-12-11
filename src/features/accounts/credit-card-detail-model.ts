import { createMoney, validateMoney, type Money } from '../../domain/money/money';
import type { CreditCardDetailTerms } from './application/account-history';

export type CreditUtilisation = Readonly<{ percentage: string; progress: number; status: 'On Track' | 'Utilised' | 'Over Utilised' }>;
export type CreditCardDetailModel = Readonly<{
  outstanding: string | null; totalLimit: string | null; availableLimit: string | null;
  utilisation: CreditUtilisation | null; dueDay: number | null; amountDue: null;
}>;

/** Display-only ratio. Over-limit presentation does not admit an over-limit write.
 * Exact comparisons determine status; only the visual progress is clamped. */
export function calculateCreditUtilisation(limit: Money, outstanding: Money): CreditUtilisation {
  const l = validateMoney(limit), d = validateMoney(outstanding);
  if (l.currency !== d.currency || l.minorUnits <= 0 || d.minorUnits < 0) throw new RangeError('Invalid utilisation');
  const denominator = BigInt(l.minorUnits), debt = BigInt(d.minorUnits);
  const bps = (debt * 20000n + denominator) / (denominator * 2n);
  const whole = bps / 100n, fraction = (bps % 100n).toString().padStart(2, '0').replace(/0+$/, '');
  return { percentage: whole.toString() + (fraction ? '.' + fraction : '') + '%',
    progress: bps >= 10000n ? 1 : Number(bps) / 10000,
    status: debt > denominator ? 'Over Utilised' : debt * 100n < denominator * 30n ? 'On Track' : 'Utilised' };
}

/** Signed verified ledger debt, never issuer availability or billed payable. */
export function projectCreditCardDetail(balance: Money, terms: CreditCardDetailTerms | undefined, format: (money: Money) => string): CreditCardDetailModel {
  const position = validateMoney(balance);
  const outstanding = position.minorUnits <= 0 ? createMoney(position.currency, -position.minorUnits || 0) : null;
  const limit = terms ? validateMoney(terms.creditLimit) : null;
  if (terms && (!limit || limit.currency !== position.currency || limit.minorUnits <= 0 ||
    !Number.isInteger(terms.dueDay) || terms.dueDay < 1 || terms.dueDay > 31 ||
    (terms.billingDay !== undefined && (!Number.isInteger(terms.billingDay) || terms.billingDay < 1 || terms.billingDay > 31)))) throw new Error('Invalid card terms');
  return { outstanding: outstanding ? format(outstanding) : null, totalLimit: limit ? format(limit) : null,
    availableLimit: outstanding && limit ? format(createMoney(limit.currency, Math.max(0, limit.minorUnits - outstanding.minorUnits))) : null,
    utilisation: outstanding && limit ? calculateCreditUtilisation(limit, outstanding) : null, dueDay: terms?.dueDay ?? null, amountDue: null };
}
