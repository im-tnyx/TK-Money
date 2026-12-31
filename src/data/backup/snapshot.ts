import type { ReadSession } from '../sqlite/database';
import { paymentReminderBackupSchema, verifyMaintenanceV12Schema, verifyMaintenanceV13Schema, verifyPaymentRemindersV11Schema } from '../sqlite/account-upgrade';
import { inspectSharedV10AccountJournalInSession } from '../accounts/shared-v6-account-journal';
import { withPaymentReminderSession } from '../sqlite/payment-reminder-session';
import { verifyReminderRecordsForBackup } from '../reminders/payment-reminder-repository';
import { createV10HistoryReminderTargetVerifier } from '../reminders/shared-account-reminder-target';

export const MAX_BACKUP_BYTES = 16 * 1024 * 1024;
export const MAX_BACKUP_ROWS = 100_000;
export type Cell = Readonly<{ type: 'text' | 'integer' | 'null'; value: string | null }>;
export type BackupTable = Readonly<{ name: string; columns: readonly string[]; rows: readonly (readonly Cell[])[] }>;
export type DatabaseSnapshot = Readonly<{ schemaVersion: 11; schema: ReturnType<typeof paymentReminderBackupSchema>;
  tables: readonly BackupTable[]; accountCount: number; databaseBytes: number }>;
const quote = (name: string) => '"' + name.replace(/"/g, '""') + '"';

/** The portable image stays V11 even when the operational owner is V12. */
export async function captureV11Snapshot(session: ReadSession): Promise<DatabaseSnapshot> {
  const version = (await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
  if (version !== 11 && version !== 12 && version !== 13) throw new Error('Unsupported backup source schema');
  const verify = version === 13 ? verifyMaintenanceV13Schema : version === 12 ? verifyMaintenanceV12Schema : verifyPaymentRemindersV11Schema;
  return withPaymentReminderSession(session, verify, async scoped => {
    const pending = await inspectSharedV10AccountJournalInSession(scoped);
    if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') throw new Error('Resolve financial recovery before backup');
    const schema = paymentReminderBackupSchema(), tables: BackupTable[] = [];
    let count = 0, bytes = 0;
    for (const table of schema.filter(row => row.type === 'table')) {
      const info = await scoped.all<{ name: string }>('PRAGMA table_info(' + quote(table.name) + ')', []);
      const columns = info.map(row => row.name);
      const size = await scoped.first<{ n: number; bytes: number }>('SELECT COUNT(*) n, COALESCE(SUM(' +
        columns.map(c => 'COALESCE(length(CAST(' + quote(c) + ' AS BLOB)),0)').join('+') + '),0) bytes FROM ' + quote(table.name), []);
      if (!size || !Number.isSafeInteger(size.n) || !Number.isSafeInteger(size.bytes)) throw new Error('Backup size unavailable');
      count += size.n; bytes += size.bytes;
      if (count > MAX_BACKUP_ROWS || bytes > MAX_BACKUP_BYTES) throw new Error('Database exceeds local backup limit');
      const query = columns.map((c, i) => 'typeof(' + quote(c) + ') t' + i + ', CAST(' + quote(c) + ' AS TEXT) v' + i).join(',');
      const rows = await scoped.all<Record<string, unknown>>('SELECT ' + query + ' FROM ' + quote(table.name) + ' ORDER BY ' + columns.map(quote).join(','), []);
      tables.push({ name: table.name, columns, rows: rows.map(row => columns.map((_, i) => {
        const type = row['t' + i], value = row['v' + i];
        if ((type !== 'null' && type !== 'integer' && type !== 'text') ||
          (type === 'null' ? value !== null : typeof value !== 'string')) throw new Error('Unsupported SQLite value');
        return { type, value } as Cell;
      })) });
    }
    // Validate every stored reminder with the existing repository's canonical/evidence rules.
    await verifyReminderRecordsForBackup(scoped, createV10HistoryReminderTargetVerifier(verify));
    const pages = await scoped.first<{ page_count: number }>('PRAGMA page_count', []);
    const page = await scoped.first<{ page_size: number }>('PRAGMA page_size', []);
    const databaseBytes = (pages?.page_count ?? NaN) * (page?.page_size ?? NaN);
    if (!Number.isSafeInteger(databaseBytes) || databaseBytes < 0) throw new Error('Database size unavailable');
    return { schemaVersion: 11, schema, tables, accountCount: tables.find(t => t.name === 'accounts')!.rows.length, databaseBytes };
  }, version);
}
