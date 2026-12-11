import { postingPrecision } from './currency';
import { createMoney, type Money } from './money';

/** Parse canonical ASCII decimal text exactly; never round user input. */
export function parseMoney(currency: unknown, text: unknown, allowNegative = false): Money {
  const precision = postingPrecision(currency);
  if (typeof text !== 'string') throw new TypeError('Amount must be decimal text');
  const match = /^(-?)([0-9]+)(?:\.([0-9]+))?$/.exec(text);
  if (!match || match[0] !== text || (match[1] === '-' && allowNegative !== true)) {
    throw new TypeError('Invalid decimal amount');
  }
  const fraction = match[3] ?? '';
  if (fraction.length > precision) throw new RangeError('Excess decimal precision');
  const digits = (match[2] + fraction.padEnd(precision, '0')).replace(/^0+(?=[0-9])/, '');
  const max = BigInt(Number.MAX_SAFE_INTEGER);
  if (digits.length > String(Number.MAX_SAFE_INTEGER).length) throw new RangeError('Amount overflow');
  const magnitude = BigInt(digits);
  if (magnitude > max) throw new RangeError('Amount overflow');
  return createMoney(currency, Number(match[1] === '-' ? -magnitude : magnitude));
}
