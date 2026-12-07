import { createAccount, type Account } from '../accounts/account';
import { validateMoney } from '../money/money';
import { projectLedgerBalances } from './balance';
import { requireBasicAccount, validateBasicLedgerHistory } from './history';
import { validateLedgerEvent, type LedgerEvent } from './ledger-validation';
import { requireFields } from './record-validation';

export type AccountOpeningPlan = Readonly<{ account: Account; opening: LedgerEvent | null }>;

/** Pure plan only; the future repository must atomically admit account and opening. */
export function planAccountOpening(accountInput: unknown, amountInput: unknown, metadataInput: unknown,
    accountsInput: unknown, eventsInput: unknown): AccountOpeningPlan {
  const account = requireBasicAccount(createAccount(accountInput));
  const amount = validateMoney(requireFields(amountInput, ['currency', 'minorUnits']));
  if (amount.currency !== account.currency) throw new Error('Opening currency mismatch');
  if (amount.minorUnits < 0) throw new Error('Negative opening policy is pending');
  const history = validateBasicLedgerHistory(accountsInput, eventsInput);
  if (history.accounts.some((item) => item.id === account.id)) throw new Error('Account identity already exists');
  // The supplied snapshot must be representable before planning any new account.
  projectLedgerBalances(history.accounts, history.events);
  if (amount.minorUnits === 0) {
    if (metadataInput !== null) throw new TypeError('Zero opening requires null event metadata');
    return Object.freeze({ account, opening: null });
  }
  const metadata = requireFields(metadataInput, ['eventId', 'entryId', 'operationKey', 'effectiveDate', 'recordedAt']);
  const accounts = [...history.accounts, account];
  const opening = validateLedgerEvent({ id: metadata.eventId, kind: 'opening', operationKey: metadata.operationKey,
    effectiveDate: metadata.effectiveDate, recordedAt: metadata.recordedAt }, [
    { id: metadata.entryId, eventId: metadata.eventId, accountId: account.id, money: amount },
  ], accounts);
  // Reject identity collisions and unrepresentable resulting totals, even across other accounts.
  projectLedgerBalances(accounts, [...history.events, opening]);
  return Object.freeze({ account, opening });
}
