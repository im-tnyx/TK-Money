import type { DatabaseSnapshot } from '../backup/snapshot';
import { isAccountType, type AccountType } from '../../domain/accounts/account-type';

export type RestoreAccountPreview = Readonly<{ id: string; name: string; type: AccountType; currency: string; status: 'active' | 'archived' }>;

/** Called only after authenticated isolated reconstruction. No balance, ledger, secrets or write port. */
export function projectRestoreAccounts(database: DatabaseSnapshot): readonly RestoreAccountPreview[] {
  const table = database.tables.find(t => t.name === 'accounts');
  if (!table || table.rows.length !== database.accountCount) throw Error('Account preview mismatch');
  const fields = ['id', 'name', 'type', 'currency', 'status'].map(field => table.columns.indexOf(field));
  if (fields.some(index => index < 0)) throw Error('Account preview schema mismatch');
  const ids = new Set<string>();
  return Object.freeze(table.rows.map(row => {
    const [id, name, type, currency, status] = fields.map(index => row[index]?.value);
    if (!id || ids.has(id) || typeof name !== 'string' || !isAccountType(type) || !currency || (status !== 'active' && status !== 'archived')) throw Error('Invalid account preview');
    ids.add(id);
    return Object.freeze({ id, name, type, currency, status });
  }));
}
