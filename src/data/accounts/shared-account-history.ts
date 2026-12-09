import { validateAccountId } from '../../domain/accounts/account-validation';
import type { SharedAccountHistory } from '../../features/accounts/application/account-history';
import type { createSqliteDatabase } from '../sqlite/database';
import { inspectSharedAccountJournalInSession, inspectSharedV4AccountJournalInSession } from './shared-account-journal';
import { loadVerifiedSharedHistory, loadVerifiedV4SharedHistory } from './shared-storage-evidence';

/** One coherent verified V3 read, using the same private manager as Save. */
export async function readSharedAccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<SharedAccountHistory | null> {
  return readVersionedHistory(database, accountId, 3);
}

/** Isolated V4 history projects current verified metadata, not original modes. */
export async function readSharedV4AccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<SharedAccountHistory | null> {
  return readVersionedHistory(database, accountId, 4);
}

async function readVersionedHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown, version: 3 | 4): Promise<SharedAccountHistory | null> {
  const id = validateAccountId(accountId);
  return database.write(async session => {
    const pending = version === 4 ? await inspectSharedV4AccountJournalInSession(session) : await inspectSharedAccountJournalInSession(session);
    if (pending.status !== 'empty') throw new Error('Account recovery required');
    const { history, projection, bankSnapshots, lifecycleSnapshots } = version === 4 ?
      await loadVerifiedV4SharedHistory(session) : await loadVerifiedSharedHistory(session);
    const account = history.accounts.find(row => row.id === id);
    if (!account || account.status !== 'active') return null;
    const balance = projection.accounts.find(row => row.accountId === id)?.balance;
    if (!balance) throw new Error('Account history unavailable');
    const movements = history.events.flatMap(({ header, entries }) => entries.filter(entry => entry.accountId === id).map(entry => Object.freeze({
      id: entry.id, accountId: id, kind: header.kind, effectiveDate: header.effectiveDate, recordedAt: header.recordedAt, money: entry.money,
    })));
    const lifecycle = lifecycleSnapshots.get(id);
    return Object.freeze({ account, balance, movements: Object.freeze(movements),
      paymentModes: lifecycle?.paymentModes ?? bankSnapshots.get(id)?.command.paymentModes ?? Object.freeze([]),
      ...(lifecycle ? { bankRevision: lifecycle.revision } : {}) });
  });
}
