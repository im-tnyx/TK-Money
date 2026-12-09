import { validateAccountId } from '../../domain/accounts/account-validation';
import type { SharedAccountHistory } from '../../features/accounts/application/account-history';
import type { createSqliteDatabase } from '../sqlite/database';
import { inspectSharedAccountJournalInSession, inspectSharedV4AccountJournalInSession, inspectSharedV5AccountJournalInSession } from './shared-account-journal';
import { loadVerifiedSharedHistory, loadVerifiedV4SharedHistory, loadVerifiedV5SharedHistory } from './shared-storage-evidence';
import { inspectBankLifecycleInSession } from './bank-lifecycle-journal';

/** One coherent verified V3 read, using the same private manager as Save. */
export async function readSharedAccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<SharedAccountHistory | null> {
  return readVersionedHistory(database, accountId, 3);
}

/** Isolated V4 history projects current verified metadata, not original modes. */
export async function readSharedV4AccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<SharedAccountHistory | null> {
  return readVersionedHistory(database, accountId, 4);
}

/** Isolated V5 history blocks both recovery slots. */
export async function readSharedV5AccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<SharedAccountHistory | null> {
  return readVersionedHistory(database, accountId, 5);
}

async function readVersionedHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown, version: 3 | 4 | 5): Promise<SharedAccountHistory | null> {
  const id = validateAccountId(accountId);
  return database.write(async session => {
    const pending = version === 5 ? await inspectSharedV5AccountJournalInSession(session) :
      version === 4 ? await inspectSharedV4AccountJournalInSession(session) : await inspectSharedAccountJournalInSession(session);
    if (pending.status !== 'empty') throw new Error('Account recovery required');
    if (version === 5 && (await inspectBankLifecycleInSession(session)).status !== 'empty') throw new Error('Bank lifecycle recovery required');
    const { history, projection, bankSnapshots, lifecycleSnapshots } = version === 5 ? await loadVerifiedV5SharedHistory(session) : version === 4 ?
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
