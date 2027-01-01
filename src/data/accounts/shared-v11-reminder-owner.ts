import type { CashCreateCommand } from '../../domain/accounts/cash/create-command';
import { verifySharedV10Result } from '../../features/accounts/application/shared-v10-account-runtime';
import { captureV11Snapshot } from '../backup/snapshot';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type ReadSession, type WriteSession } from '../sqlite/database';
import { PAYMENT_REMINDER_MIGRATIONS } from '../sqlite/payment-reminder-migrations';
import { ISOLATED_RECEIPT_MIGRATIONS, MAINTENANCE_IDENTITY_MIGRATIONS } from '../sqlite/maintenance-receipt-migrations';
import { verifyInvestmentV10Schema, verifyMaintenanceV12Schema, verifyMaintenanceV13Schema, verifyPaymentRemindersV11Schema } from '../sqlite/account-upgrade';
import { advanceV13Generation, readV13Identity } from '../sqlite/maintenance-identity-v13';
import { withPaymentReminderSession } from '../sqlite/payment-reminder-session';
import { createSharedV10AccountJournal, inspectSharedV10AccountJournalInSession } from './shared-v6-account-journal';
import { createPaymentReminderRepository, verifyReminderRecordsForBackup } from '../reminders/payment-reminder-repository';
import { createV10HistoryReminderTargetVerifier } from '../reminders/shared-account-reminder-target';
import { inspectMaintenanceReceiptContinuity, maintenanceReceipt, sameMaintenanceReceipt, validateMaintenanceReceipt,
  type MaintenanceReceipt } from '../maintenance/atomic-receipt';
import { financialDigest, isUnattemptedReset, validateMaintenanceIntent, type MaintenanceIntent } from '../maintenance/coordinator';
import { makeBackupPayload } from '../backup/container';
import { validateAccount } from '../../domain/accounts/account';

/** One manager/connection/queue for V10 financial commands and V11 preferences.
 * Existing pending V10 work must be explicitly recovered before migration. */
export function createSharedV11ReminderOwner(open: () => Promise<SqliteDriver>) {
  return createSharedReminderOwner(open, 11);
}

/** Isolated QA owner for the same financial journal on operational V12.
 * The V11-only factory remains exact and refuses a newer database. */
export function createSharedV12ReminderOwner(open: () => Promise<SqliteDriver>) {
  return createSharedReminderOwner(open, 12);
}

export function createSharedV13ReminderOwner(open: () => Promise<SqliteDriver>, expected: Readonly<{ installationId: string; databaseId: string }>,
    recoveryIntent?: MaintenanceIntent) {
  return createSharedReminderOwner(open, 13, expected, recoveryIntent);
}

function createSharedReminderOwner(open: () => Promise<SqliteDriver>, version: 11 | 12 | 13,
    expected?: Readonly<{ installationId: string; databaseId: string }>, recoveryIntent?: MaintenanceIntent) {
  const v12 = version >= 12;
  let maintenanceToken: object | null = null;
  let initialized = false;
  let recoveryClaimed = false;
  const ordinary = () => {
    if (maintenanceToken) throw new Error('Financial owner reserved for maintenance');
  };
  const verify = version === 13 ? verifyMaintenanceV13Schema : v12 ? verifyMaintenanceV12Schema : verifyPaymentRemindersV11Schema;
  const scope = <S extends ReadSession, T>(session: S, work: (session: S) => Promise<T>) =>
    withPaymentReminderSession(session, verify, work, version);
  async function verifyUnattempted(session: ReadSession, intent: MaintenanceIntent) {
    validateMaintenanceIntent(intent);
    if (!expected || !isUnattemptedReset(intent) || intent.scope !== expected.databaseId) {
      throw new SqliteFoundationError('migration-pending');
    }
    const identity = await readV13Identity(session);
    if (identity.installationId !== expected.installationId || identity.databaseId !== expected.databaseId) {
      throw new SqliteFoundationError('unsupported-schema');
    }
    const receipts = await session.all<MaintenanceReceipt>(
      'SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts ORDER BY generation,operationId', []);
    for (const [index, receipt] of receipts.entries()) {
      validateMaintenanceReceipt(receipt);
      if (receipt.databaseId !== identity.databaseId || receipt.scope !== intent.scope ||
          receipt.generation !== index || receipt.operationId === intent.id) {
        throw new SqliteFoundationError('migration-pending');
      }
    }
    if (receipts.length !== identity.generation || (receipts.at(-1)?.operationId ?? null) !== identity.lastOperationId) {
      throw new SqliteFoundationError('migration-pending');
    }
  }
  async function inspectRecovery(session: ReadSession, intent = recoveryIntent, completedAdmission = false) {
    if (version !== 13 || !expected || !intent) throw new SqliteFoundationError('migration-pending');
    validateMaintenanceIntent(intent);
    if (intent.scope !== expected.databaseId ||
        !['reset-financial', 'reset-app'].includes(intent.kind) ||
        intent.databaseAttempted !== true ||
        ['intent', 'notifications'].includes(intent.phase)) throw new SqliteFoundationError('migration-pending');
    const identity = await readV13Identity(session);
    if (identity.installationId !== expected.installationId || identity.databaseId !== expected.databaseId) {
      throw new SqliteFoundationError('unsupported-schema');
    }
    await inspectMaintenanceReceiptContinuity(session);
    const receipts = await session.all<MaintenanceReceipt>(
      'SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts ORDER BY generation,operationId', []);
    if (receipts.length === 0 || receipts.at(-1)?.operationId !== intent.id) throw new SqliteFoundationError('migration-pending');
    const receipt = receipts[receipts.length - 1];
    validateMaintenanceReceipt(receipt);
    const bound = maintenanceReceipt(intent, { databaseId: expected.databaseId,
      generation: receipt.generation, sourceDigest: intent.sourceDigest });
    if (!sameMaintenanceReceipt(receipt, bound)) throw new SqliteFoundationError('migration-pending');
    const advanced = identity.generation === receipt.generation + 1 && identity.lastOperationId === receipt.operationId;
    const unadvanced = identity.generation === receipt.generation &&
      (receipt.generation === 0 ? identity.lastOperationId === null :
        receipts.at(-2)?.operationId === identity.lastOperationId && receipts.at(-2)?.generation === receipt.generation - 1);
    if (!advanced && !unadvanced) throw new SqliteFoundationError('migration-pending');
    if (advanced && !['generation', 'verify', 'complete'].includes(intent.phase)) {
      throw new SqliteFoundationError('migration-pending');
    }
    if ((intent.phase === 'verify' || intent.phase === 'complete') && !advanced) {
      throw new SqliteFoundationError('migration-pending');
    }
    if (!completedAdmission) {
      const database = await captureV11Snapshot(session);
      if (financialDigest(makeBackupPayload(database, intent.preferences, intent.createdAt)) !== receipt.targetDigest) {
        throw new SqliteFoundationError('migration-pending');
      }
    }
    return Object.freeze({ operationId: receipt.operationId, databaseId: identity.databaseId,
      generation: identity.generation, phase: intent.phase, advanced });
  }
  const raw = createSqliteDatabase(open, version === 13 ? MAINTENANCE_IDENTITY_MIGRATIONS :
    v12 ? ISOLATED_RECEIPT_MIGRATIONS : PAYMENT_REMINDER_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (expected && version === 13) {
        const identity = await readV13Identity(session);
        if (identity.installationId !== expected.installationId || identity.databaseId !== expected.databaseId) {
          throw new SqliteFoundationError('unsupported-schema');
        }
        if (recoveryIntent && isUnattemptedReset(recoveryIntent)) await verifyUnattempted(session, recoveryIntent);
        else if (recoveryIntent) await inspectRecovery(session, recoveryIntent, recoveryIntent.phase === 'complete');
        else if (identity.generation !== 0 || identity.lastOperationId !== null ||
            await session.first('SELECT 1 FROM reset_operation_receipts LIMIT 1', [])) throw new SqliteFoundationError('migration-pending');
        return scope(session, async scoped => { await inspectSharedV10AccountJournalInSession(scoped); });
      }
      if (expected) throw new SqliteFoundationError('unsupported-schema');
      if (v12 && version === 12) return scope(session, async scoped => { await inspectSharedV10AccountJournalInSession(scoped); });
      if (version === 11) return withPaymentReminderSession(session, verifyPaymentRemindersV11Schema,
        async scoped => {
          const pending = await inspectSharedV10AccountJournalInSession(scoped);
          if (v12) {
            if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') {
              throw new SqliteFoundationError('migration-pending');
            }
            await verifyReminderRecordsForBackup(scoped,
              createV10HistoryReminderTargetVerifier(verifyPaymentRemindersV11Schema));
          }
        });
      if (version !== 10) throw new SqliteFoundationError('unsupported-schema');
      await verifyInvestmentV10Schema(session);
      const pending = await inspectSharedV10AccountJournalInSession(session);
      if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') throw new SqliteFoundationError('migration-pending');
    },
    async afterMigrations(session) { await scope(session, async scoped => {
      await inspectSharedV10AccountJournalInSession(scoped);
      if (expected) {
        const identity = await readV13Identity(scoped);
        if (identity.installationId !== expected.installationId || identity.databaseId !== expected.databaseId) {
          throw new SqliteFoundationError('unsupported-schema');
        }
        if (recoveryIntent && isUnattemptedReset(recoveryIntent)) await verifyUnattempted(scoped, recoveryIntent);
        else if (recoveryIntent) await inspectRecovery(scoped, recoveryIntent, recoveryIntent.phase === 'complete');
      }
    }); },
  });
  const database = Object.freeze({ snapshot: raw.snapshot,
    initialize: async () => { ordinary(); await raw.initialize(); initialized = true;
      if (recoveryIntent) maintenanceToken = Object.freeze({}); },
    close: async () => { await raw.close(); maintenanceToken = null; initialized = false; },
    read: <T>(work: (session: ReadSession) => Promise<T>) => { ordinary(); return raw.read(session => scope(session, work)); },
    write: <T>(work: (session: WriteSession) => Promise<T>) => { ordinary(); return raw.write(session => scope(session, work)); },
  });
  const reminders = createPaymentReminderRepository(database, createV10HistoryReminderTargetVerifier(verify));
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
    captureBackup: () => { ordinary(); return raw.snapshot(captureV11Snapshot); },
    inspectMaintenanceRecovery: async () => {
      if (!initialized || !recoveryIntent) throw new Error('Maintenance recovery unavailable');
      return raw.snapshot(session => scope(session, inspectRecovery));
    },
    async admitCompletedMaintenance() {
      if (!initialized || !maintenanceToken || recoveryIntent?.phase !== 'complete' || recoveryClaimed) throw new Error('Completed admission unavailable');
      const verified = await raw.snapshot(session => scope(session, scoped => inspectRecovery(scoped, recoveryIntent, true)));
      if (!verified.advanced) throw new Error('Completed generation unavailable');
      maintenanceToken = null;
    },
    async admitUnattemptedMaintenance(recordAbandonment?: (intent: MaintenanceIntent) => Promise<void>) {
      if (!initialized || !maintenanceToken || !recoveryIntent || !isUnattemptedReset(recoveryIntent) || recoveryClaimed) {
        throw new Error('Unattempted admission unavailable');
      }
      await raw.snapshot(session => scope(session, scoped => verifyUnattempted(scoped, recoveryIntent)));
      if (recoveryIntent.phase !== 'abandoned') {
        if (!recordAbandonment) throw new Error('Abandonment verification unavailable');
        await recordAbandonment(recoveryIntent);
      }
      maintenanceToken = null;
    },
    async inspectMaintenanceIdentity() {
      ordinary();
      if (version !== 13 || !expected || !initialized) throw new Error('V13 identity unavailable');
      return raw.snapshot(session => scope(session, readV13Identity));
    },
    /** Committed recovery can read and advance the bound generation only.
     * No financial SQL writer or destructive replay is issued. */
    async claimCommittedRecovery() {
      if (!initialized || !recoveryIntent || !maintenanceToken || recoveryClaimed) throw new Error('Recovery claim unavailable');
      recoveryClaimed = true;
      const token = maintenanceToken;
      const requireCurrent = () => { if (maintenanceToken !== token) throw new Error('Stale recovery'); };
      const bound = (intent: MaintenanceIntent) => {
        validateMaintenanceIntent(intent);
        for (const key of ['id', 'scope', 'kind', 'createdAt', 'sourceDigest', 'targetDigest', 'artifactId', 'preferences'] as const) {
          if (JSON.stringify(intent[key]) !== JSON.stringify(recoveryIntent[key])) throw new Error('Recovery binding changed');
        }
      };
      return Object.freeze({
        isCurrent: () => maintenanceToken === token,
        read: <T>(work: (session: ReadSession) => Promise<T>) => { requireCurrent(); return raw.snapshot(session => scope(session, work)); },
        async write<T>(_work: (session: WriteSession) => Promise<T>): Promise<T> { throw new Error('Recovery cannot repeat financial mutation'); },
        async advance(intent: MaintenanceIntent) {
          requireCurrent(); bound(intent);
          if (intent.phase !== 'generation') throw new Error('Recovery phase mismatch');
          await raw.write(session => scope(session, async scoped => {
            await inspectRecovery(scoped, intent);
            const receipt = await scoped.first<MaintenanceReceipt>('SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts WHERE operationId=?', [intent.id]);
            validateMaintenanceReceipt(receipt);
            const identity = await readV13Identity(scoped);
            await advanceV13Generation(scoped, { ...identity, generation: receipt.generation }, receipt);
          }));
        },
        async release(intent: MaintenanceIntent) {
          requireCurrent(); bound(intent);
          if (intent.phase !== 'complete') throw new Error('Recovery incomplete');
          const state = await raw.snapshot(session => scope(session, scoped => inspectRecovery(scoped, intent)));
          if (!state.advanced) throw new Error('Generation unverified');
          maintenanceToken = null;
        },
      });
    },
    /** One existing owner connection and queue. Claim fences new ordinary calls
     * before waiting for previously queued work. No production issuer is wired. */
    async claimMaintenance() {
      if (!v12 || !initialized || maintenanceToken) throw new Error('Maintenance owner unavailable');
      const token = Object.freeze({});
      maintenanceToken = token;
      await raw.snapshot(session => scope(session, async scoped => {
        const pending = await inspectSharedV10AccountJournalInSession(scoped);
        if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') {
          throw new SqliteFoundationError('migration-pending');
        }
        await inspectMaintenanceReceiptContinuity(scoped);
      }));
      let writeStarted = false;
      const current = () => maintenanceToken === token;
      const requireCurrent = () => { if (!current()) throw new Error('Stale maintenance owner'); };
      return Object.freeze({
        isCurrent: current,
        read: <T>(work: (session: ReadSession) => Promise<T>) => {
          requireCurrent(); return raw.snapshot(session => scope(session, work));
        },
        write: <T>(work: (session: WriteSession) => Promise<T>) => {
          requireCurrent(); writeStarted = true; return raw.write(session => scope(session, work));
        },
        async advance(intent: MaintenanceIntent) {
          requireCurrent();
          if (intent.phase !== 'generation') throw new Error('Maintenance phase mismatch');
          writeStarted = true;
          await raw.write(session => scope(session, async scoped => {
            await inspectRecovery(scoped, intent);
            const receipt = await scoped.first<MaintenanceReceipt>('SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts WHERE operationId=?', [intent.id]);
            validateMaintenanceReceipt(receipt);
            const identity = await readV13Identity(scoped);
            await advanceV13Generation(scoped, { ...identity, generation: receipt.generation }, receipt);
          }));
        },
        async cancelUnstarted(intent: MaintenanceIntent | null, recordAbandonment: () => Promise<void>) {
          requireCurrent();
          if (writeStarted) throw new Error('Maintenance write already attempted');
          if (intent) await raw.snapshot(session => scope(session, scoped => verifyUnattempted(scoped, intent)));
          await recordAbandonment();
          requireCurrent();
          maintenanceToken = null;
        },
        async release(intent: MaintenanceIntent) {
          requireCurrent();
          if (intent.phase !== 'complete') throw new Error('Maintenance incomplete');
          const state = await raw.snapshot(session => scope(session, scoped => inspectRecovery(scoped, intent)));
          if (!state.advanced) throw new Error('Generation unverified');
          maintenanceToken = null;
        },
        async readOwnedCreditCardIds(): Promise<readonly string[]> {
          requireCurrent();
          if (version !== 13 || !expected) throw new Error('V13 maintenance identity unavailable');
          return raw.snapshot(session => scope(session, async scoped => {
            const identity = await readV13Identity(scoped);
            if (identity.installationId !== expected.installationId || identity.databaseId !== expected.databaseId) {
              throw new Error('Maintenance identity changed');
            }
            await verifyReminderRecordsForBackup(scoped, createV10HistoryReminderTargetVerifier(verify));
            const rows = await scoped.all('SELECT id,name,type,currency,status FROM accounts', []);
            const accounts = rows.map(validateAccount);
            const ids = accounts.filter(account => account.type === 'credit-card' && account.status === 'active')
              .map(account => account.id);
            if (new Set(ids).size !== ids.length) throw new Error('Reminder ownership ambiguous');
            return Object.freeze(ids);
          }));
        },
      });
    } });
}
