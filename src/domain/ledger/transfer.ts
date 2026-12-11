import { validateAccountId } from '../accounts/account-validation';
import { createMoney, validateMoney, type Money } from '../money/money';
import { projectLedgerBalances, type BalanceProjection } from './balance';
import { validateBasicLedgerHistory } from './history';
import { validateLedgerEvent, type LedgerEvent } from './ledger-validation';
import { requireFields } from './record-validation';

export type TransferBalance = Readonly<{ accountId: string; before: Money; after: Money }>;
export type TransferPlan = Readonly<{ event: LedgerEvent; source: TransferBalance; destination: TransferBalance }>;

function balanceOf(projection: BalanceProjection, accountId: string): Money {
  const item = projection.accounts.find((account) => account.accountId === accountId);
  if (!item) throw new Error('Missing account balance');
  return item.balance;
}

/** Pure forward-append simulation over supplied history, not an available-funds or posting guarantee. */
export function planTransfer(input: unknown, accountsInput: unknown, eventsInput: unknown): TransferPlan {
  const record = requireFields(input, ['sourceAccountId', 'destinationAccountId', 'amount', 'eventId',
    'sourceEntryId', 'destinationEntryId', 'operationKey', 'effectiveDate', 'recordedAt']);
  const sourceId = validateAccountId(record.sourceAccountId);
  const destinationId = validateAccountId(record.destinationAccountId);
  if (sourceId === destinationId) throw new Error('Transfer accounts must be distinct');
  const amount = validateMoney(requireFields(record.amount, ['currency', 'minorUnits']));
  if (amount.minorUnits <= 0) throw new RangeError('Transfer amount must be positive');
  const history = validateBasicLedgerHistory(accountsInput, eventsInput);
  const source = history.accounts.find((account) => account.id === sourceId);
  const destination = history.accounts.find((account) => account.id === destinationId);
  if (!source || !destination) throw new Error('Unknown transfer account');
  if (source.status !== 'active' || destination.status !== 'active') throw new Error('Transfer accounts must be active');
  if (source.currency !== destination.currency || source.currency !== amount.currency) throw new Error('Transfer currency mismatch');
  const event = validateLedgerEvent({ id: record.eventId, kind: 'transfer', operationKey: record.operationKey,
    effectiveDate: record.effectiveDate, recordedAt: record.recordedAt }, [
    { id: record.sourceEntryId, eventId: record.eventId, accountId: sourceId, money: createMoney(amount.currency, -amount.minorUnits) },
    { id: record.destinationEntryId, eventId: record.eventId, accountId: destinationId, money: amount },
  ], history.accounts);
  // Do not use later-effective funds in a past candidate. Actual admission and same-day ordering are deferred.
  if (history.events.some((prior) => prior.header.effectiveDate > event.header.effectiveDate)) {
    throw new Error('Transfer date precedes supplied history');
  }
  const before = projectLedgerBalances(history.accounts, history.events);
  const sourceBefore = balanceOf(before, sourceId);
  if (sourceBefore.minorUnits < amount.minorUnits) throw new RangeError('Insufficient source balance in supplied history');
  // Revalidate the appended snapshot, including cross-event collisions and every returned total's range.
  const after = projectLedgerBalances(history.accounts, [...history.events, event]);
  return Object.freeze({ event,
    source: Object.freeze({ accountId: sourceId, before: sourceBefore, after: balanceOf(after, sourceId) }),
    destination: Object.freeze({ accountId: destinationId, before: balanceOf(before, destinationId), after: balanceOf(after, destinationId) }),
  });
}
