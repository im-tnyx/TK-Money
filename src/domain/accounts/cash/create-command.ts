import { createAccount, type Account } from '../account';
import { requireAccountFields } from '../account-validation';
import { parseMoney } from '../../money/parser';
import type { Money } from '../../money/money';
import { validateEffectiveDate, validateRecordedAt } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateLedgerId } from '../../ledger/record-validation';

export type CashCreateCommand = Readonly<{
  kind: 'cash'; name: string; currency: Money['currency']; openingAmount: string;
  effectiveDate: string; operationKey: string; accountId: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
}>;
export const CASH_CREATE_PAYLOAD_VERSION = 1;
export type CashCreatePlanInput = Readonly<{
  account: Account; amount: Money; effectiveDate: string; operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; effectiveDate: string; recordedAt: string }> | null;
  canonicalPayload: string;
}>;

/** Candidate with explicit amount, date and identities. No UI defaults or production ID/date policy. */
export function prepareCashCreate(input: unknown): CashCreatePlanInput {
  const raw = requireAccountFields(input, ['kind', 'name', 'currency', 'openingAmount', 'effectiveDate', 'operationKey', 'accountId', 'opening']);
  if (raw.kind !== 'cash') throw new TypeError('Expected Cash command');
  const account = createAccount({ id: raw.accountId, name: raw.name, type: 'cash', currency: raw.currency });
  const amount = parseMoney(account.currency, raw.openingAmount);
  const effectiveDate = validateEffectiveDate(raw.effectiveDate);
  const operationKey = validateOperationKey(raw.operationKey);
  let opening: CashCreatePlanInput['opening'] = null;
  if (amount.minorUnits === 0) {
    if (raw.opening !== null) throw new TypeError('Zero opening requires null metadata');
  } else {
    const metadata = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    opening = Object.freeze({ eventId: validateLedgerId(metadata.eventId), entryId: validateLedgerId(metadata.entryId),
      operationKey: validateOperationKey(metadata.operationKey), effectiveDate, recordedAt: validateRecordedAt(metadata.recordedAt) });
  }
  const canonicalPayload = JSON.stringify({ kind: 'cash', name: account.name, currency: account.currency,
    openingMinorUnits: amount.minorUnits, effectiveDate });
  return Object.freeze({ account, amount, effectiveDate, operationKey, opening, canonicalPayload });
}
