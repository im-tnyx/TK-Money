import { ACCOUNT_NAME_MAX_LENGTH } from '../../domain/accounts/account-validation';
import { ACCOUNT_AMOUNT_INTEGER_DIGITS, accountAmountLimits } from '../../domain/money/amount-policy';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';

/** Presentation metadata derived from the same domain policy as draft/write admission.
 * Views do not parse or validate monetary commands.
 */
export const accountNameInput = Object.freeze({
  maxLength: ACCOUNT_NAME_MAX_LENGTH,
  accessibilityHint: 'Maximum ' + ACCOUNT_NAME_MAX_LENGTH + ' characters',
});

export function accountAmountHint(currency: CurrencyCode, allowNegative: boolean): string {
  const { precision } = accountAmountLimits(currency);
  return 'Maximum ' + ACCOUNT_AMOUNT_INTEGER_DIGITS + ' whole-number digits and ' + precision + ' decimal digits' +
    (allowNegative ? '; negative amounts allowed.' : '.');
}
