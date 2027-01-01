import columns from '../backup/columns.json';
import { validateBackupPayload, makeBackupPayload, type BackupPayload } from '../backup/container';
import { captureV11Snapshot, MAX_BACKUP_BYTES, MAX_BACKUP_ROWS, type DatabaseSnapshot, type BackupTable, type Cell } from '../backup/snapshot';
import { createSqliteDatabase, type SqliteDriver, type WriteSession, type ReadSession } from '../sqlite/database';
import { PAYMENT_REMINDER_MIGRATIONS } from '../sqlite/payment-reminder-migrations';
import { paymentReminderBackupSchema, verifyPaymentRemindersV11Schema, verifyMaintenanceV12Schema, verifyMaintenanceV13Schema, createFreshV10DevelopmentDatabase } from '../sqlite/account-upgrade';
import { readV13Identity } from '../sqlite/maintenance-identity-v13';
import { inspectMaintenanceReceiptContinuity } from './atomic-receipt';
import { createSharedV11ReminderOwner } from '../accounts/shared-v11-reminder-owner';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import type { PreferenceSnapshot } from '../backup/preference-keys';

export const sameFinancialImage = (a: DatabaseSnapshot, b: DatabaseSnapshot) =>
  JSON.stringify(a.tables) === JSON.stringify(b.tables) && a.accountCount === b.accountCount;
const quote = (value: string) => '"' + value.replace(/"/g, '""') + '"';

async function verifyOperationalMaintenanceSchema(session: ReadSession): Promise<12 | 13> {
  const version = (await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
  if (version === 12) { await verifyMaintenanceV12Schema(session); return 12; }
  if (version === 13) { await verifyMaintenanceV13Schema(session); await readV13Identity(session); return 13; }
  throw new Error('Unsupported maintenance schema');
}

async function retainedV13Metadata(session: ReadSession): Promise<string | null> {
  if (await verifyOperationalMaintenanceSchema(session) !== 13) return null;
  await inspectMaintenanceReceiptContinuity(session);
  return JSON.stringify({ identity: await readV13Identity(session),
    receipts: await session.all('SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts ORDER BY generation,operationId', []) });
}

/** Trusted maintenance primitive. Caller MUST hold the existing owner's write
 * transaction and exclusive maintenance admission. Native wiring is withheld
 * until atomic receipt identity and platform isolation are resolved. Artifact SQL
 * is never executed; only this release's canonical schema/column inventory is used. */
export async function replaceV11FinancialImage(session: WriteSession, payload: BackupPayload): Promise<DatabaseSnapshot> {
  validateBackupPayload(payload);
  await verifyPaymentRemindersV11Schema(session);
  await captureV11Snapshot(session); // Refuse occupied journals/corrupt source, even for reset.
  await replaceCanonicalRows(session, payload);
  await verifyPaymentRemindersV11Schema(session);
  const result = await captureV11Snapshot(session);
  if (!sameFinancialImage(result, payload.database)) throw new Error('Financial reconstruction differs');
  return result;
}

async function replaceCanonicalRows(session: WriteSession, payload: BackupPayload): Promise<void> {
  const canonical = paymentReminderBackupSchema();
  // Immutable-history guards are removed ONLY inside the caller's transaction,
  // restored before verification/commit, or restored by transaction rollback.
  await session.run('PRAGMA defer_foreign_keys = ON', []);
  for (const trigger of canonical.filter(item => item.type === 'trigger')) await session.run('DROP TRIGGER ' + quote(trigger.name), []);
  for (const name of Object.keys(columns).reverse()) await session.run('DELETE FROM ' + quote(name), []);
  for (const table of payload.database.tables) {
    for (const row of table.rows) {
      const values = row.map(cell => cell.type === 'integer' ? 'CAST(? AS INTEGER)' : '?');
      await session.run('INSERT INTO ' + quote(table.name) + ' (' + table.columns.map(quote).join(',') + ') VALUES (' + values.join(',') + ')', row.map(cell => cell.value));
    }
  }
  for (const trigger of canonical.filter(item => item.type === 'trigger')) await session.run(trigger.sql, []);
}

/** Isolated compatibility boundary only. Exact physical V12 or V13 is checked first.
 * Only the reviewed portable V11 inventory is projected. Existing V11 scratch
 * reconstruction independently validates all history and reminders. No archive,
 * native opener, schema spoofing or production snapshot admission is added. */
export async function captureIsolatedV12FinancialImage(session: ReadSession, preferences: PreferenceSnapshot, at: string,
    scratch: () => Promise<SqliteDriver>): Promise<BackupPayload> {
  await verifyOperationalMaintenanceSchema(session);
  for (const name of ['pending_account_create', 'pending_bank_lifecycle']) {
    if (await session.first('SELECT 1 FROM ' + name + ' LIMIT 1', [])) throw new Error('Resolve financial recovery first');
  }
  const tables: BackupTable[] = [];
  let count = 0, bytes = 0;
  for (const [name, fields] of Object.entries(columns)) {
    const actual = await session.all<{ name: string }>('PRAGMA table_info(' + quote(name) + ')', []);
    if (JSON.stringify(actual.map(c => c.name)) !== JSON.stringify(fields)) throw new Error('Financial inventory differs');
    const rows = await session.all<Record<string, unknown>>('SELECT ' +
      fields.map((c, i) => 'typeof(' + quote(c) + ') t' + i + ',CAST(' + quote(c) + ' AS TEXT) v' + i).join(',') +
      ' FROM ' + quote(name) + ' ORDER BY ' + fields.map(quote).join(','), []);
    const typed = rows.map(row => fields.map((_, i): Cell => {
      const type = row['t' + i], value = row['v' + i];
      if ((type !== 'null' && type !== 'integer' && type !== 'text') ||
          (type === 'null' ? value !== null : typeof value !== 'string')) throw new Error('Unsupported financial value');
      bytes += typeof value === 'string' ? new TextEncoder().encode(value).length : 0;
      return { type, value } as Cell;
    }));
    count += rows.length;
    if (count > MAX_BACKUP_ROWS || bytes > MAX_BACKUP_BYTES) throw new Error('Financial image exceeds fixture limit');
    tables.push({ name, columns: fields, rows: typed });
  }
  // Preserve the canonical descriptor order used by captureV11Snapshot.
  tables.sort((a, b) => a.name.localeCompare(b.name));
  const payload = makeBackupPayload({ schemaVersion: 11, schema: paymentReminderBackupSchema(), tables,
    accountCount: tables.find(t => t.name === 'accounts')!.rows.length, databaseBytes: 0 }, preferences, at);
  await validateRestoreImage(payload, scratch);
  return payload;
}

export async function replaceIsolatedV12FinancialImage(session: WriteSession, target: BackupPayload,
    scratch: () => Promise<SqliteDriver>): Promise<void> {
  const retained = await retainedV13Metadata(session);
  await captureIsolatedV12FinancialImage(session, target.preferences, target.createdAt, scratch);
  await validateRestoreImage(target, scratch);
  await replaceCanonicalRows(session, target);
  const actual = await captureIsolatedV12FinancialImage(session, target.preferences, target.createdAt, scratch);
  if (!sameFinancialImage(actual.database, target.database)) throw new Error('Financial reconstruction differs');
  if (retained !== await retainedV13Metadata(session)) throw new Error('Maintenance metadata changed');
}

/** Complete reconstruction/financial validation in a fresh isolated scratch DB.
 * Caller supplies a memory-only driver, never the active/retained native file. */
export async function validateRestoreImage(payload: BackupPayload, openScratch: () => Promise<SqliteDriver>): Promise<void> {
  validateBackupPayload(payload);
  const scratch = createSqliteDatabase(openScratch, PAYMENT_REMINDER_MIGRATIONS);
  try {
    await scratch.initialize();
    await scratch.write(session => replaceV11FinancialImage(session, payload));
    const verified = await scratch.snapshot(captureV11Snapshot);
    if (!sameFinancialImage(verified, payload.database)) throw new Error('Restoration verification differs');
  } finally { await scratch.close(); }
}

/** Uses the original fresh bootstrap and its original Cash command/evidence.
 * It never resets a real DB. The resulting target is verified before maintenance. */
export async function prepareResetImage(currency: CurrencyCode, preferences: PreferenceSnapshot, at: string,
  openScratch: () => Promise<SqliteDriver>): Promise<BackupPayload> {
  const fresh = createFreshV10DevelopmentDatabase(openScratch, currency, at.slice(0, 10));
  try { await fresh.initialize(); } finally { await fresh.close(); }
  const owner = createSharedV11ReminderOwner(openScratch);
  try {
    await owner.initialize();
    const database = await owner.captureBackup();
    if (database.accountCount !== 1 || database.tables.find(t => t.name === 'ledger_entries')?.rows.length !== 0 ||
        database.tables.find(t => t.name === 'payment_reminder_preferences')?.rows.length !== 0) throw new Error('Default Cash verification failed');
    return makeBackupPayload(database, preferences, at);
  } finally { await owner.close(); }
}
