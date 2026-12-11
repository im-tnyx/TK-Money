import { createMoney, validateMoney, type Money } from './money';

function checkedResult(currency: Money['currency'], value: bigint): Money {
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (value > max || value < -max) throw new RangeError('Money overflow');
  return createMoney(currency, Number(value));
}

function unitsIn(currency: Money['currency'], value: unknown): bigint {
  const money = validateMoney(value);
  if (money.currency !== currency) throw new TypeError('Currency mismatch');
  return BigInt(money.minorUnits);
}

export function addMoney(left: Money, right: Money): Money {
  const base = validateMoney(left);
  return checkedResult(base.currency, BigInt(base.minorUnits) + unitsIn(base.currency, right));
}

export function subtractMoney(left: Money, right: Money): Money {
  const base = validateMoney(left);
  return checkedResult(base.currency, BigInt(base.minorUnits) - unitsIn(base.currency, right));
}

/** Exact intermediate sum, with one final range check independent of entry order. */
export function sumMoney(currency: unknown, values: readonly Money[]): Money {
  const zero = createMoney(currency, 0);
  let total = BigInt(0);
  for (const value of values) total += unitsIn(zero.currency, value);
  return checkedResult(zero.currency, total);
}
