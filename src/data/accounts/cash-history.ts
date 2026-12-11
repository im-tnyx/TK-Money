import { validateAccountId } from '../../domain/accounts/account-validation';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import type { AccountHistory } from '../../features/accounts/application/account-history';
import type { createSqliteDatabase } from '../sqlite/database';
import { loadBasicHistory } from './basic-history';

/** Same manager as the list. A read-only callback inside BEGIN IMMEDIATE keeps
 * account, ledger and balance in one coherent snapshot, even across connections. */
export async function readCashAccountHistory(database: ReturnType<typeof createSqliteDatabase>, accountId: unknown): Promise<AccountHistory | null> {
  const id = validateAccountId(accountId);
  return database.write(async session => {
    const history = await loadBasicHistory(session);
    const projection = projectLedgerBalances(history.accounts, history.events);
    const account = history.accounts.find(row => row.id === id);
    if (!account || account.type !== 'cash' || account.status !== 'active') return null;
    const balance = projection.accounts.find(row => row.accountId === id)?.balance;
    if (!balance) throw new Error('Account history unavailable');
    const movements = history.events.flatMap(({ header, entries }) => entries.filter(entry => entry.accountId === id).map(entry => Object.freeze({
      id: entry.id, accountId: id, kind: header.kind, effectiveDate: header.effectiveDate, recordedAt: header.recordedAt, money: entry.money,
    })));
    return Object.freeze({ account, balance, movements: Object.freeze(movements) });
  });
}
