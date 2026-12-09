import { proposeAccountArchive, renameAccount } from '../../domain/accounts/account-lifecycle';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../domain/accounts/cash/lifecycle-command';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import type { CashLifecycleResult } from '../../features/accounts/application/cash-repository';
import type { createSqliteDatabase, WriteSession } from '../sqlite/database';
import { loadBasicHistory } from './basic-history';
import { loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory } from './shared-storage-evidence';

/** Candidate: only name/status updates; a fresh serialized read supplies the balance and stale-form check. */
export async function manageCashAccount(database: ReturnType<typeof createSqliteDatabase>, input: CashLifecycleCommand): Promise<CashLifecycleResult> {
  const command = prepareCashLifecycle(input);
  return database.write(async session => {
    if ((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version !== 1) throw new Error('Cash journal lifecycle not enabled');
    return writeCashLifecycleInSession(session, command);
  });
}

/** Trusted metadata writer: the caller must admit the schema and journal state
 * inside the same serialized write. Never expose this helper to a screen. */
export async function writeCashLifecycleInSession(session: WriteSession, command: CashLifecycleCommand, version?: 6 | 7 | 8 | 9 | 10): Promise<CashLifecycleResult> {
  const mixed = version === 10 ? await loadVerifiedV10SharedHistory(session) : version === 9 ? await loadVerifiedV9SharedHistory(session) : version === 8 ? await loadVerifiedV8SharedHistory(session) : version === 7 ? await loadVerifiedV7SharedHistory(session) : version === 6 ? await loadVerifiedV6SharedHistory(session) : undefined;
  const history = mixed?.history ?? await loadBasicHistory(session);
  const account = history.accounts.find(item => item.id === command.accountId);
  if (!account) return Object.freeze({ status: 'not-found' });
  if (account.type !== 'cash') return Object.freeze({ status: 'wrong-type' });
  if (account.status !== 'active') return Object.freeze({ status: 'archived' });
  if (account.name !== command.expectedName) return Object.freeze({ status: 'stale' });
  const projection = mixed?.projection ?? projectLedgerBalances(history.accounts, history.events);
  const balance = projection.accounts.find(item => item.accountId === account.id)?.balance;
  if (!balance) throw new Error('Missing Cash balance');
  const where = " WHERE id=? AND type='cash' AND status='active' AND name=? AND currency=?";
  const keys = [account.id, account.name, account.currency];
  if (command.kind === 'cash.rename') {
    const next = renameAccount(account, command.name);
    if (next.name === account.name) return Object.freeze({ status: 'unchanged', account });
    if ((await session.run('UPDATE accounts SET name=?' + where, [next.name, ...keys])).changes !== 1) throw new Error('Unexpected Cash lifecycle update result');
    return Object.freeze({ status: 'updated', account: next });
  }
  if (balance.minorUnits !== 0) return Object.freeze({ status: 'nonzero-balance' });
  const next = proposeAccountArchive(account, { accountId: account.id, balance });
  if ((await session.run('UPDATE accounts SET status=?' + where, [next.status, ...keys])).changes !== 1) throw new Error('Unexpected Cash lifecycle update result');
  return Object.freeze({ status: 'updated', account: next });
}
