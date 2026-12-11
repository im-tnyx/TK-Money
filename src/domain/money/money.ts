import { isPostingCurrency, type PostingCurrency } from './currency';

export type Money = Readonly<{ currency: PostingCurrency; minorUnits: number }>;

/** Validate every untrusted monetary value at the domain boundary. */
export function createMoney(currency: unknown, minorUnits: unknown): Money {
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported posting currency');
  if (typeof minorUnits !== 'number' || !Number.isSafeInteger(minorUnits)) {
    throw new RangeError('Minor units must be a safe integer');
  }
  return Object.freeze({ currency, minorUnits: minorUnits === 0 ? 0 : minorUnits });
}

export function validateMoney(value: unknown): Money {
  if (value === null || typeof value !== 'object' || Array.isArray(value) ||
      !Object.hasOwn(value, 'currency') || !Object.hasOwn(value, 'minorUnits')) {
    throw new TypeError('Invalid money');
  }
  const record = value as Record<string, unknown>;
  return createMoney(record.currency, record.minorUnits);
}
