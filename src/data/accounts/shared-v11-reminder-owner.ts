import type { CashCreateCommand } from '../../domain/accounts/cash/create-command';
import { verifySharedV10Result } from '../../features/accounts/application/shared-v10-account-runtime';
import { captureV11Snapshot } from '../backup/snapshot';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type ReadSession, type WriteSession } from '../sqlite/database';
import { PAYMENT_REMINDER_MIGRATIONS } from '../sqlite/payment-reminder-migrations';
import { verifyInvestmentV10Schema, verifyPaymentRemindersV11Schema } from '../sqlite/account-upgrade';
import { withPaymentReminderSession } from '../sqlite/payment-reminder-session';
import { createSharedV10AccountJournal, inspectSharedV10AccountJournalInSession } from './shared-v6-account-journal';
import { createPaymentReminderRepository } from '../reminders/payment-reminder-repository';
import { createV10HistoryReminderTargetVerifier } from '../reminders/shared-account-reminder-target';

/** One manager/connection/queue for V10 financial commands and V11 preferences.
 * Existing pending V10 work must be explicitly recovered before migration. */
export function createSharedV11ReminderOwner(open: () => Promise<SqliteDriver>) {
  const scope = <S extends ReadSession, T>(session: S, work: (session: S) => Promise<T>) =>
    withPaymentReminderSession(session, verifyPaymentRemindersV11Schema, work);
  const raw = createSqliteDatabase(open, PAYMENT_REMINDER_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 11) return scope(session, async scoped => { await inspectSharedV10AccountJournalInSession(scoped); });
      if (version !== 10) throw new SqliteFoundationError('unsupported-schema');
      await verifyInvestmentV10Schema(session);
      const pending = await inspectSharedV10AccountJournalInSession(session);
      if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') throw new SqliteFoundationError('migration-pending');
    },
    async afterMigrations(session) { await scope(session, async scoped => { await inspectSharedV10AccountJournalInSession(scoped); }); },
  });
  const database = Object.freeze({ snapshot: raw.snapshot, initialize: raw.initialize, close: raw.close,
    read: <T>(work: (session: ReadSession) => Promise<T>) => raw.read(session => scope(session, work)),
    write: <T>(work: (session: WriteSession) => Promise<T>) => raw.write(session => scope(session, work)),
  });
  const reminders = createPaymentReminderRepository(database, createV10HistoryReminderTargetVerifier(verifyPaymentRemindersV11Schema));
  const journal = createSharedV10AccountJournal(database);
  return Object.freeze({ ...journal,
    async importCash(command: CashCreateCommand) {
      const pending = await journal.inspect();
      if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') throw Error('Resolve financial recovery first');
      await journal.stage(command);
      const result = await journal.commit(command);
      if (result.status !== 'committed') throw Error('Import commit unverified');
      verifySharedV10Result(await journal.list(), command, command.accountId);
      await journal.acknowledge(command);
    }, initialize: database.initialize, close: database.close, reminders,
    captureBackup: () => raw.snapshot(captureV11Snapshot) });
}
