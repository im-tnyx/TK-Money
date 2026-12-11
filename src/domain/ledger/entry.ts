import { validateAccountId } from '../accounts/account-validation';
import { validateMoney, type Money } from '../money/money';
import { requireFields, validateLedgerId } from './record-validation';

export type LedgerEntry = Readonly<{ id: string; eventId: string; accountId: string; money: Money }>;

export function validateLedgerEntry(value: unknown): LedgerEntry {
  const record = requireFields(value, ['id', 'eventId', 'accountId', 'money']);
  const id = validateLedgerId(record.id);
  const eventId = validateLedgerId(record.eventId);
  const accountId = validateAccountId(record.accountId);
  const money = validateMoney(requireFields(record.money, ['currency', 'minorUnits']));
  if (money.minorUnits === 0) throw new RangeError('Zero ledger entry');
  return Object.freeze({ id, eventId, accountId, money });
}
