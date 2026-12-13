import columns from '../backup/columns.json';
import { validateBackupPayload, makeBackupPayload, type BackupPayload } from '../backup/container';
import { captureV11Snapshot, type DatabaseSnapshot } from '../backup/snapshot';
import { createSqliteDatabase, type SqliteDriver, type WriteSession } from '../sqlite/database';
import { PAYMENT_REMINDER_MIGRATIONS } from '../sqlite/payment-reminder-migrations';
import { paymentReminderBackupSchema, verifyPaymentRemindersV11Schema, createFreshV10DevelopmentDatabase } from '../sqlite/account-upgrade';
import { createSharedV11ReminderOwner } from '../accounts/shared-v11-reminder-owner';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import type { PreferenceSnapshot } from '../backup/preference-keys';

export const sameFinancialImage = (a: DatabaseSnapshot, b: DatabaseSnapshot) =>
  JSON.stringify(a.tables) === JSON.stringify(b.tables) && a.accountCount === b.accountCount;
const quote = (value: string) => '"' + value.replace(/"/g, '""') + '"';

/** Trusted maintenance primitive. Caller MUST hold the existing owner's write
 * transaction and exclusive maintenance admission. Native wiring is withheld
 * until atomic receipt identity and platform isolation are resolved. Artifact SQL
 * is never executed; only this release's canonical schema/column inventory is used. */
export async function replaceV11FinancialImage(session: WriteSession, payload: BackupPayload): Promise<DatabaseSnapshot> {
  validateBackupPayload(payload);
  await verifyPaymentRemindersV11Schema(session);
  await captureV11Snapshot(session); // Refuse occupied journals/corrupt source, even for reset.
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
  await verifyPaymentRemindersV11Schema(session);
  const result = await captureV11Snapshot(session); // Existing financial/evidence/reminder verifiers.
  if (!sameFinancialImage(result, payload.database)) throw new Error('Financial reconstruction differs');
  return result;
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
