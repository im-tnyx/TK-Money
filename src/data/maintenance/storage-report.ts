import type { DatabaseSnapshot } from '../backup/snapshot';

/** Supplied only by an actual provider adapter after verifying connection and inventory.
 * The current local storage inspector never supplies this capability. */
export type VerifiedCloudStorage = Readonly<{
  provider: 'icloud' | 'google-drive';
  connectionVerified: true;
  inventoryVerified: true;
  savedBackups: number;
  bytes: number;
}>;

export type StorageReport = Readonly<{
  databaseBytes: number;
  schemaVersion: number;
  accounts: number;
  active: number;
  archived: number;
  transactions: number;
  backupBytes: number | null;
  backups: number | null;
  cloud?: VerifiedCloudStorage | null;
}>;
type ObservedFile = Readonly<{ bytes: number; status: string }>;
/** Logical SQLite page allocation and observed scoped backup files only.
 * The result excludes WAL/SHM, other app files and remote/cloud storage. */
export function projectStorageReport(database: DatabaseSnapshot, files: readonly ObservedFile[] | null): StorageReport {
  const accounts = database.tables.find(table => table.name === 'accounts');
  const ledger = database.tables.find(table => table.name === 'ledger_events');
  if (!accounts || !ledger || accounts.rows.length !== database.accountCount
    || !Number.isSafeInteger(database.databaseBytes) || database.databaseBytes < 0) throw Error('Database metrics unavailable');
  const statusColumn = accounts.columns.indexOf('status');
  const kindColumn = ledger.columns.indexOf('kind');
  if (statusColumn < 0 || kindColumn < 0) throw Error('Database metrics unavailable');
  let active = 0, archived = 0, transactions = 0;
  for (const row of accounts.rows) {
    const status = row[statusColumn];
    if (status?.type !== 'text') throw Error('Account inventory unavailable');
    if (status.value === 'active') active++;
    else if (status.value === 'archived') archived++;
    else throw Error('Account inventory unavailable');
  }
  for (const row of ledger.rows) {
    const kind = row[kindColumn];
    if (kind?.type !== 'text' || !kind.value) throw Error('Transaction inventory unavailable');
    if (kind.value !== 'opening') transactions++;
  }
  const bytes = files?.reduce((sum, file) => sum + file.bytes, 0);
  const inventoryMeasured = files !== null && files.every(file => Number.isSafeInteger(file.bytes) && file.bytes >= 0)
    && Number.isSafeInteger(bytes);
  const countMeasured = inventoryMeasured && files!.every(file => file.status === 'not-rechecked' || file.status === 'incomplete');
  return Object.freeze({
    databaseBytes: database.databaseBytes,
    schemaVersion: database.schemaVersion,
    accounts: database.accountCount,
    active,
    archived,
    transactions,
    backupBytes: inventoryMeasured ? bytes! : null,
    backups: countMeasured ? files!.filter(file => file.status === 'not-rechecked').length : null,
  });
}
