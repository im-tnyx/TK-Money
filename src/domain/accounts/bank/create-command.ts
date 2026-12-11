import { createAccount, type Account } from '../account';
import { normalizeNewAccountName, requireAccountFields } from '../account-validation';
import { parseNewOpeningAmount } from '../../money/amount-policy';
import type { Money } from '../../money/money';
import { validateEffectiveDate, validateRecordedAt } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateLedgerId } from '../../ledger/record-validation';
import { prepareBankPaymentModes, type BankPaymentMode } from './payment-modes';

export type BankCreateCommand = Readonly<{
  kind: 'bank'; name: string; currency: Money['currency']; openingAmount: string;
  effectiveDate: string; operationKey: string; accountId: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
  paymentModes: readonly BankPaymentMode[];
}>;
export type BankCreatePlanInput = Readonly<{
  account: Account; amount: Money; effectiveDate: string; operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; effectiveDate: string; recordedAt: string }> | null;
  paymentModes: readonly BankPaymentMode[];
}>;

/** New Bank command candidate, deliberately not a persisted payload/recovery decoder.
 * No generated identities, UI defaults, database admission, ledger writes or Save activation. */
export function prepareBankCreate(input: unknown): BankCreatePlanInput {
  const raw = requireAccountFields(input, ['kind', 'name', 'currency', 'openingAmount', 'effectiveDate', 'operationKey', 'accountId', 'opening', 'paymentModes']);
  if (raw.kind !== 'bank') throw new TypeError('Expected Bank command');
  const account = createAccount({ id: raw.accountId, name: normalizeNewAccountName(raw.name), type: 'bank', currency: raw.currency });
  const amount = parseNewOpeningAmount('bank', account.currency, raw.openingAmount);
  const effectiveDate = validateEffectiveDate(raw.effectiveDate);
  const operationKey = validateOperationKey(raw.operationKey);
  let opening: BankCreatePlanInput['opening'] = null;
  if (amount.minorUnits === 0) {
    if (raw.opening !== null) throw new TypeError('Zero opening requires null metadata');
  } else {
    const metadata = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    const openingKey = validateOperationKey(metadata.operationKey);
    if (openingKey === operationKey) throw new Error('Create and opening operation keys must differ');
    opening = Object.freeze({ eventId: validateLedgerId(metadata.eventId), entryId: validateLedgerId(metadata.entryId),
      operationKey: openingKey, effectiveDate, recordedAt: validateRecordedAt(metadata.recordedAt) });
  }
  const paymentModes = prepareBankPaymentModes(raw.paymentModes);
  return Object.freeze({ account, amount, effectiveDate, operationKey, opening, paymentModes });
}
