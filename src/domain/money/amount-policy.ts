import type { AccountType } from '../accounts/account-type';
import { isPostingCurrency, postingPrecision } from './currency';
import { validateMoney, type Money } from './money';
import { parseMoney } from './parser';

/** Product limits are separate from the technical safe-integer money contract. */
export const ACCOUNT_AMOUNT_POLICY_VERSION = 1;
export const ACCOUNT_AMOUNT_INTEGER_DIGITS = 7;

export function accountAmountLimits(currency: unknown) {
  const precision = postingPrecision(currency);
  const maximum = 10n ** BigInt(ACCOUNT_AMOUNT_INTEGER_DIGITS + precision) - 1n;
  if (2n * maximum > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount policy exceeds technical capacity');
  const max = Number(maximum);
  return Object.freeze({ precision, openingMagnitude: max, cashMinimumBalance: -max, cashMaximumBalance: max,
    cashMaximumPosting: Number(2n * maximum), unsignedInputLength: ACCOUNT_AMOUNT_INTEGER_DIGITS + (precision ? precision + 1 : 0) });
}

/** Draft admission never truncates a paste. Incomplete edit states are not committed amounts. */
export function isAccountAmountDraft(currency: unknown, text: unknown, allowNegative = false): text is string {
  if (!isPostingCurrency(currency) || typeof text !== 'string') return false;
  const { precision, unsignedInputLength } = accountAmountLimits(currency);
  if (text.length > unsignedInputLength + (allowNegative ? 1 : 0)) return false;
  const sign = allowNegative ? '-?' : '';
  const fraction = precision === 0 ? '' : '(?:\\.[0-9]{0,' + precision + '})?';
  return new RegExp('^' + sign + '[0-9]{0,' + ACCOUNT_AMOUNT_INTEGER_DIGITS + '}' + fraction + '$').exec(text)?.[0] === text;
}

/** New basic-account opening admission. Existing history/receipts use their structural contract. */
export function validateNewOpeningAmount(type: AccountType, input: unknown): Money {
  if (type !== 'cash' && type !== 'bank' && type !== 'wallet') throw new Error('Special account policy is pending');
  const money = validateMoney(input);
  if (type !== 'bank' && money.minorUnits < 0) throw new RangeError('Negative opening is not allowed for this account');
  if (Math.abs(money.minorUnits) > accountAmountLimits(money.currency).openingMagnitude) throw new RangeError('Opening amount exceeds product limit');
  return money;
}

/** Command boundary: exact blank defaults belong to the editor, never this parser. */
export function parseNewOpeningAmount(type: AccountType, currency: unknown, text: unknown): Money {
  if (!isAccountAmountDraft(currency, text, type === 'bank')) throw new RangeError('Invalid opening amount or product limit');
  return validateNewOpeningAmount(type, parseMoney(currency, text, type === 'bank'));
}
