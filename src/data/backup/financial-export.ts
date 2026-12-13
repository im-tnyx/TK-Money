import { validateBackupPayload, type BackupPayload } from './container';
import { MAX_BACKUP_BYTES } from './snapshot';
/** Portable record format, deliberately not an input to Restore. Integers stay
 * decimal strings with explicit SQLite type tags; no float/CSV precision loss. */
export function encodeFinancialExport(payload: BackupPayload): string {
  validateBackupPayload(payload);
  const exported = {
    format: 'tk-money-financial-records', version: 1, createdAt: payload.createdAt,
    schemaVersion: 11, restorableBackup: false,
    warning: 'Unencrypted sensitive financial records. This file cannot be restored as a TK Money backup.',
    tables: payload.database.tables.filter(t => !t.name.startsWith('pending_')).map(table => ({
      name: table.name, records: table.rows.map(row => Object.fromEntries(table.columns.map((name, i) => [name, row[i]]))),
    })),
  };
  const text = JSON.stringify(exported);
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) throw new Error('Export exceeds 16 MiB limit');
  return text;
}
export async function writeFinancialExport(content: string, file: { create(): void; write(value: string): Promise<void>; text(): Promise<string> }): Promise<void> {
  file.create(); // Exclusive create; the native port sets overwrite:false.
  await file.write(content);
  if (await file.text() !== content) throw new Error('Export readback differs');
}
