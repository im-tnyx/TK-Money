import type { DatabaseSnapshot } from '../backup/snapshot';

export type StorageReport = Readonly<{
  databaseBytes: number;
  schemaVersion: number;
  accounts: number;
  archived: number;
  transactions: number;
  backupBytes: number | null;
  backups: number | null;
}>;
type ObservedFile = Readonly<{ bytes: number; status: string }>;
/** Logical SQLite page allocation and observed scoped backup files only.
 * The result excludes WAL/SHM, other app files and remote/cloud storage. */
export function projectStorageReport(database: DatabaseSnapshot, files: readonly ObservedFile[] | null): StorageReport {
  const accounts = database.tables.find(table => table.name === 'accounts');
  const ledger = database.tables.find(table => table.name === 'ledger_events');
  if (!accounts || !ledger || accounts.rows.length !== database.accountCount
    || !Number.isSafeInteger(database.databaseBytes) || database.databaseBytes < 0) throw Error('Database metrics unavailable');
  const bytes = files?.reduce((sum, file) => sum + file.bytes, 0);
  const inventoryMeasured = files !== null && files.every(file => Number.isSafeInteger(file.bytes) && file.bytes >= 0)
    && Number.isSafeInteger(bytes);
  return Object.freeze({
    databaseBytes: database.databaseBytes,
    schemaVersion: database.schemaVersion,
    accounts: database.accountCount,
    archived: accounts.rows.filter(row => row[4].value === 'archived').length,
    transactions: ledger.rows.filter(row => row[1].value !== 'opening').length,
    backupBytes: inventoryMeasured ? bytes! : null,
    backups: inventoryMeasured ? files!.filter(file => file.status !== 'incomplete').length : null,
  });
}
