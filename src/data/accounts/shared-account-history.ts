import { validateAccountId } from '../../domain/accounts/account-validation';
import type { SharedAccountHistory } from '../../features/accounts/application/account-history';
import type { createSqliteDatabase } from '../sqlite/database';
import { inspectSharedAccountJournalInSession } from './shared-account-journal';
import { loadVerifiedSharedHistory } from './shared-storage-evidence';

/** One coherent verified V3 read, using the same private manager as Save. */
export async function readSharedAccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<SharedAccountHistory | null> {
  const id = validateAccountId(accountId);
  return database.write(async session => {
    if ((await inspectSharedAccountJournalInSession(session)).status !== 'empty') throw new Error('Account recovery required');
    const { history, projection, bankSnapshots } = await loadVerifiedSharedHistory(session);
    const account = history.accounts.find(row => row.id === id);
    if (!account || account.status !== 'active') return null;
    const balance = projection.accounts.find(row => row.accountId === id)?.balance;
    if (!balance) throw new Error('Account history unavailable');
    const movements = history.events.flatMap(({ header, entries }) => entries.filter(entry => entry.accountId === id).map(entry => Object.freeze({
      id: entry.id, accountId: id, kind: header.kind, effectiveDate: header.effectiveDate, recordedAt: header.recordedAt, money: entry.money,
    })));
    return Object.freeze({ account, balance, movements: Object.freeze(movements),
      paymentModes: bankSnapshots.get(id)?.command.paymentModes ?? Object.freeze([]) });
  });
}
