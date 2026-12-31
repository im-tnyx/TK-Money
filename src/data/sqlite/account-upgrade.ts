import { PAYMENT_REMINDER_MIGRATIONS } from './payment-reminder-migrations';
import { paymentReminderSessionVersion, withPaymentReminderSession } from './payment-reminder-session';
import { ISOLATED_RECEIPT_MIGRATIONS, MAINTENANCE_RECEIPT_SQL, MAINTENANCE_IDENTITY_V13_SQL } from './maintenance-receipt-migrations';
import { inspectSharedV10AccountJournalInSession } from '../accounts/shared-v6-account-journal';
import { verifyReminderRecordsForBackup } from '../reminders/payment-reminder-repository';
import { createV10HistoryReminderTargetVerifier } from '../reminders/shared-account-reminder-target';
import { verifyCashHistory } from '../accounts/cash-storage-evidence';
import { writeCashCreateInSession } from '../accounts/cash-repository';
import { prepareCashCreate } from '../../domain/accounts/cash/create-command';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { inspectCashJournalInSession, inspectSharedCashJournalInSession } from '../accounts/cash-journal';
import { inspectSharedAccountJournalInSession, inspectSharedV4AccountJournalInSession, inspectSharedV5AccountJournalInSession } from '../accounts/shared-account-journal';
import { CASH_JOURNAL_MIGRATIONS } from './cash-journal-migrations';
import { ACCOUNT_JOURNAL_MIGRATIONS } from './account-journal-migrations';
import { BANK_LIFECYCLE_MIGRATIONS } from './bank-lifecycle-migrations';
import { BANK_LIFECYCLE_JOURNAL_MIGRATIONS } from './bank-lifecycle-journal-migrations';
import { CREDIT_CARD_MIGRATIONS } from './credit-card-migrations';
import { OUTSTANDING_CARD_MIGRATIONS } from './outstanding-card-migrations';
import { WALLET_MIGRATIONS } from './wallet-migrations';
import { LOAN_MIGRATIONS } from './loan-migrations';
import { INVESTMENT_MIGRATIONS } from './investment-migrations';
import { inspectSharedV6AccountJournalInSession, inspectSharedV7AccountJournalInSession } from '../accounts/shared-v6-account-journal';
import { inspectBankLifecycleInSession } from '../accounts/bank-lifecycle-journal';
import { loadVerifiedBankLifecycleHistory, verifyPristineBankLifecycleHistory, verifyPristineCreditCardV6History, loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV8SharedHistoryUnderOwnerSchema, loadVerifiedV9SharedHistory, loadVerifiedV9SharedHistoryUnderOwnerSchema, loadVerifiedV10SharedHistory } from '../accounts/shared-storage-evidence';
import { createFreshBootstrapSqliteDatabase, createSqliteDatabase, SqliteFoundationError, type ReadSession, type SqliteDriver } from './database';

type SchemaRow = { name: string; type: string; sql: string };

function requireConsistent(value: unknown): asserts value {
  if (!value) throw new SqliteFoundationError('unsupported-schema');
}

/** Only parse the repository's fixed, trusted migration statements. This is not a
 * general SQL parser. Unknown statement shapes fail closed, never normalize stored DDL. */
function expectedSchema(version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11): Map<string, SchemaRow> {
  const expected = new Map<string, SchemaRow>();
  const migrations = version === 11 ? PAYMENT_REMINDER_MIGRATIONS : version === 10 ? INVESTMENT_MIGRATIONS : version === 9 ? LOAN_MIGRATIONS : version === 8 ? WALLET_MIGRATIONS : version === 7 ? OUTSTANDING_CARD_MIGRATIONS : version === 6 ? CREDIT_CARD_MIGRATIONS : version === 5 ? BANK_LIFECYCLE_JOURNAL_MIGRATIONS : version === 4 ? BANK_LIFECYCLE_MIGRATIONS : ACCOUNT_JOURNAL_MIGRATIONS;
  for (const migration of migrations.slice(0, version)) {
    const statements = migration.sql.trim().split(/(?=^(?:CREATE |INSERT |DROP )\b)/m).map(sql => sql.trim()).filter(Boolean);
    for (const sql of statements) {
      const create = /^CREATE (?:UNIQUE )?(TABLE|INDEX|TRIGGER) ([a-z_][a-z0-9_]*)(?:\s|\()/.exec(sql);
      const drop = /^DROP (TABLE|TRIGGER) ([a-z_][a-z0-9_]*);$/.exec(sql);
      if (create) {
        requireConsistent(!expected.has(create[2]) && sql.endsWith(';'));
        expected.set(create[2], { name: create[2], type: create[1].toLowerCase(), sql: sql.slice(0, -1) });
      } else if (drop) {
        requireConsistent((drop[1] === 'TABLE' || version >= 6) && expected.get(drop[2])?.type === drop[1].toLowerCase());
        requireConsistent(expected.delete(drop[2]));
      } else {
        requireConsistent(sql === 'INSERT INTO account_v3_empty_cash_guard SELECT COUNT(*) FROM pending_cash_create;' ||
          (version >= 4 && (sql === 'INSERT INTO account_v4_empty_create_guard SELECT COUNT(*) FROM pending_account_create;' ||
            sql === 'INSERT INTO bank_mode_identities SELECT mode_id,account_id,owner_type FROM bank_payment_modes;')) ||
          (version >= 5 && sql === 'INSERT INTO account_v5_empty_create_guard SELECT COUNT(*) FROM pending_account_create;') ||
          (version >= 6 && (sql === 'INSERT INTO account_v6_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;' ||
            sql === 'INSERT INTO account_v6_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;')) ||
          (version >= 7 && (sql === 'INSERT INTO account_v7_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;' ||
            sql === 'INSERT INTO account_v7_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;')) ||
          (version >= 8 && (sql === 'INSERT INTO account_v8_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;' ||
            sql === 'INSERT INTO account_v8_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;')) ||
          (version >= 9 && (sql === 'INSERT INTO account_v9_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;' ||
            sql === 'INSERT INTO account_v9_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;')) ||
          (version >= 10 && (sql === 'INSERT INTO account_v10_empty_slots_guard SELECT COUNT(*) FROM pending_account_create;' ||
            sql === 'INSERT INTO account_v10_empty_slots_guard SELECT COUNT(*) FROM pending_bank_lifecycle;')));
      }
    }
  }
  return expected;
}

async function verifySchema(session: ReadSession, version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13): Promise<void> {
  const expected = expectedSchema(version === 12 || version === 13 ? 11 : version);
  if (version >= 12) {
    expected.set('reset_operation_receipts', {
      name: 'reset_operation_receipts', type: 'table', sql: MAINTENANCE_RECEIPT_SQL.slice(0, -1),
    });
  }
  if (version === 13) expected.set('maintenance_identity', { name: 'maintenance_identity', type: 'table',
    sql: MAINTENANCE_IDENTITY_V13_SQL.slice(0, -1) });
  const rows = await session.all<SchemaRow>("SELECT name,type,sql FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_'", []);
  requireConsistent(rows.length === expected.size);
  for (const row of rows) {
    const known = expected.get(row.name);
    requireConsistent(known && row.type === known.type && row.sql === known.sql);
    expected.delete(row.name);
  }
  requireConsistent(expected.size === 0);
  requireConsistent((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === version);
  requireConsistent(await session.first('PRAGMA foreign_key_check', []) === null);
  const integrity = await session.all<{ quick_check: string }>('PRAGMA quick_check', []);
  requireConsistent(integrity.length === 1 && integrity[0].quick_check === 'ok');
}

async function verifyV3Foundation(session: ReadSession, inspect: (session: ReadSession) => Promise<unknown>): Promise<void> {
  await verifySchema(session, 3);
  await inspect(session); // Validate evidence without auto-posting.
}

/** Isolated V3 preflight candidate. Never use for the live native opener yet.
 * The caller supplies an exclusively owned synthetic fixture connection. On
 * migration-pending the manager rolls back/closes; resolve using the existing
 * explicit V2 recovery path before attempting upgrade again. No automatic recovery. */
export function createGuardedAccountUpgradeDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedUpgrade(open, inspectSharedCashJournalInSession);
}

/** Mixed Cash/Bank guarded manager. Only the exclusive synthetic owner may bind a native location. */
export function createGuardedSharedAccountDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedUpgrade(open, inspectSharedAccountJournalInSession);
}

function createGuardedUpgrade(open: () => Promise<SqliteDriver>, inspect: (session: ReadSession) => Promise<unknown>) {
  return createSqliteDatabase(open, ACCOUNT_JOURNAL_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return; // Manager already rejects nonempty version-zero schema.
      if (version === 3) { await verifyV3Foundation(session, inspect); return; }
      requireConsistent(version === 2);
      await verifySchema(session, 2);
      await verifyCashHistory(session);
      const state = await inspectCashJournalInSession(session);
      if (state.status !== 'empty') throw new SqliteFoundationError('migration-pending');
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 3);
      await verifyV3Foundation(session, inspect);
    },
  });
}

/** V2 recovery-only connection: no migration from a different version. The
 * exclusive composition owner exposes only explicit inspection/recovery. */
export function createGuardedLegacyRecoveryDatabase(open: () => Promise<SqliteDriver>) {
  async function verify(session: ReadSession, version: number): Promise<void> {
    requireConsistent(version === 2);
    await verifySchema(session, 2);
    await verifyCashHistory(session);
    await inspectCashJournalInSession(session);
  }
  return createSqliteDatabase(open, CASH_JOURNAL_MIGRATIONS, { beforeMigrations: verify, afterMigrations: verify });
}

/** C3f2 isolated V4 migration fixture. Existing V2 recovery and the native
 * V3 owner are untouched. An occupied or invalid V3 slot never migrates.
 * Until lifecycle replay is implemented, only pristine V4 is accepted. */
export function createGuardedBankLifecycleFixtureDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedV4Fixture(open, verifyPristineBankLifecycleHistory);
}

/** C3f3 isolated repository owner. Replays receipts; no native binding or V4 create admission. */
export function createGuardedBankLifecycleRepositoryDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedV4Fixture(open, loadVerifiedBankLifecycleHistory);
}

/** C3f4a isolated shared V4 owner: verifies existing lifecycle evidence and
 * exact prepared/committed create slots on restart, without auto-posting.
 * Migration from V3 still requires explicit resolution of any old slot. */
export function createGuardedSharedV4AccountDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedV4Fixture(open, inspectSharedV4AccountJournalInSession);
}

function createGuardedV4Fixture(open: () => Promise<SqliteDriver>, verify: (session: ReadSession) => Promise<unknown>) {
  async function verifyV4(session: ReadSession, version: number): Promise<void> {
    requireConsistent(version === 4);
    await verifySchema(session, 4);
    await verify(session);
  }
  return createSqliteDatabase(open, BANK_LIFECYCLE_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 4) { await verifyV4(session, version); return; }
      requireConsistent(version === 3);
      await verifySchema(session, 3);
      const pending = await inspectSharedAccountJournalInSession(session);
      if (pending.status !== 'empty') throw new SqliteFoundationError('migration-pending');
    },
    afterMigrations: verifyV4,
  });
}


/** Isolated V5 manager. Only exact verified V3/V4 with empty create slot, or
 * fresh V0, can migrate. Existing V5 recovery is inspected, never resumed. */
export function createGuardedSharedV5AccountDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedV5(open, false);
}

/** Only a verified occupied older slot produces this version-specific handoff.
 * Failed rollback or close supersedes it with the foundation's terminal error. */
export class SharedV5MigrationPendingError extends SqliteFoundationError {
  constructor(readonly version: 2 | 3 | 4) { super('migration-pending'); }
}

/** Isolated owner composition candidate. V2 is admitted only after exact
 * legacy schema/history verification, never by unguarded migration. */
export function createGuardedSyntheticV5AccountDatabase(open: () => Promise<SqliteDriver>) {
  return createGuardedV5(open, true);
}

function createGuardedV5(open: () => Promise<SqliteDriver>, allowV2: boolean) {
  async function verifyV5(session: ReadSession, version: number): Promise<void> {
    requireConsistent(version === 5);
    await verifySchema(session, 5);
    await inspectSharedV5AccountJournalInSession(session);
  }
  return createSqliteDatabase(open, BANK_LIFECYCLE_JOURNAL_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 5) { await verifyV5(session, version); return; }
      if (version === 2 && allowV2) {
        await verifySchema(session, 2);
        await verifyCashHistory(session);
        const pending = await inspectCashJournalInSession(session);
        if (pending.status !== 'empty') throw new SharedV5MigrationPendingError(2);
        return;
      }
      requireConsistent(version === 3 || version === 4);
      await verifySchema(session, version);
      const pending = version === 4 ? await inspectSharedV4AccountJournalInSession(session) : await inspectSharedAccountJournalInSession(session);
      if (pending.status !== 'empty') throw new SharedV5MigrationPendingError(version);
    },
    afterMigrations: verifyV5,
  });
}


/** Exact old version only; an occupied slot is required on open. The owner
 * exposes only recovery actions and closes this manager before retrying V5. */
export function createGuardedPriorSharedRecoveryDatabase(open: () => Promise<SqliteDriver>, version: 3 | 4) {
  async function verify(session: ReadSession, actual: number): Promise<void> {
    requireConsistent(actual === version);
    await verifySchema(session, version);
    const state = version === 4 ? await inspectSharedV4AccountJournalInSession(session) : await inspectSharedAccountJournalInSession(session);
    requireConsistent(state.status !== 'empty');
  }
  return createSqliteDatabase(open, version === 4 ? BANK_LIFECYCLE_MIGRATIONS : ACCOUNT_JOURNAL_MIGRATIONS,
    { beforeMigrations: verify, afterMigrations: verify });
}

/** C5c3 isolated migration fixture, not a V6 runtime owner. Only exact V5
 * with verified empty slots or fresh V0 can enter; postflight verifies the
 * preserved basic evidence and refuses all card data until a V6 reader exists. */
export function createGuardedCreditCardFixtureDatabase(open: () => Promise<SqliteDriver>) {
  async function verifyV6(session: ReadSession, version: number): Promise<void> {
    requireConsistent(version === 6);
    await verifySchema(session, 6);
    await verifyPristineCreditCardV6History(session);
  }
  return createSqliteDatabase(open, CREDIT_CARD_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 6) { await verifyV6(session, version); return; }
      requireConsistent(version === 5);
      await verifySchema(session, 5);
      const create = await inspectSharedV5AccountJournalInSession(session);
      const lifecycle = await inspectBankLifecycleInSession(session);
      if (create.status !== 'empty' || lifecycle.status !== 'empty') throw new SqliteFoundationError('migration-pending');
    },
    afterMigrations: verifyV6,
  });
}

/** Read-only isolated V6 fixture owner. Opens ONLY an existing exact V6
 * database with both slots empty. No migrations, mutation API, auto-recovery,
 * native binding or readiness from incomplete committed evidence. */
export function createGuardedCreditCardHistoryReader(open: () => Promise<SqliteDriver>) {
  async function readReadyHistory(session: ReadSession) {
    await verifySchema(session, 6);
    requireConsistent(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
    requireConsistent(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
    return loadVerifiedV6SharedHistory(session);
  }
  const database = createSqliteDatabase(open, CREDIT_CARD_MIGRATIONS, {
    async beforeMigrations(_session, version) { requireConsistent(version === 6); },
    async afterMigrations(session, version) {
      requireConsistent(version === 6);
      await readReadyHistory(session);
    },
  });
  // BEGIN IMMEDIATE gives a coherent snapshot for schema, slots and evidence.
  // Return detached reconstructed records, never the underlying connection.
  return Object.freeze({
    initialize: database.initialize,
    readHistory: () => database.write(readReadyHistory),
    close: database.close,
  });
}

/** Exact schema gate for trusted V6 transaction-scoped repositories.
 * Does not admit history, pending slots or a migration. */
export function verifyCreditCardV6Schema(session: ReadSession): Promise<void> {
  return verifySchema(session, 6);
}

/** Exact schema gate only; the V7 history and both slots remain separate. */
export function verifyOutstandingCardV7Schema(session: ReadSession): Promise<void> {
  return verifySchema(session, 7);
}

async function readReadyV7History(session: ReadSession) {
  await verifyOutstandingCardV7Schema(session);
  requireConsistent(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
  requireConsistent(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
  return loadVerifiedV7SharedHistory(session);
}

/** Synthetic migration fixture only. Accept fresh V0, exact verified V6
 * with both intents explicitly resolved, or fully verified idle V7. Never
 * upgrade a live native owner, skip versions of populated history, or
 * automatically recover. Existing V6 records are not rewritten. */
export function createGuardedOutstandingCardFixtureDatabase(open: () => Promise<SqliteDriver>) {
  return createSqliteDatabase(open, OUTSTANDING_CARD_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 7) { await readReadyV7History(session); return; }
      requireConsistent(version === 6);
      const pending = await inspectSharedV6AccountJournalInSession(session);
      if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') {
        throw new SqliteFoundationError('migration-pending');
      }
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 7);
      await readReadyV7History(session);
    },
  });
}

/** Exact V7, idle-only read composition. No write or migration API exposed. */
export function createGuardedOutstandingCardHistoryReader(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, OUTSTANDING_CARD_MIGRATIONS, {
    async beforeMigrations(_session, version) { requireConsistent(version === 7); },
    async afterMigrations(session, version) {
      requireConsistent(version === 7);
      await readReadyV7History(session);
    },
  });
  return Object.freeze({ initialize: database.initialize,
    readHistory: () => database.write(readReadyV7History), close: database.close });
}

export function verifyWalletV8Schema(session: ReadSession): Promise<void> {
  return verifySchema(session, 8);
}
async function readReadyV8History(session: ReadSession) {
  await verifyWalletV8Schema(session);
  requireConsistent(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
  requireConsistent(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
  return loadVerifiedV8SharedHistory(session);
}
/** Migration fixture only, never a native opener. V0, exact verified idle V7
 * or verified idle V8; no automatic recovery, downgrade or skipped history. */
export function createGuardedWalletFixtureDatabase(open: () => Promise<SqliteDriver>) {
  return createSqliteDatabase(open, WALLET_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 8) { await readReadyV8History(session); return; }
      requireConsistent(version === 7);
      const pending = await inspectSharedV7AccountJournalInSession(session);
      if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') {
        throw new SqliteFoundationError('migration-pending');
      }
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 8);
      await readReadyV8History(session);
    },
  });
}

/** Exact schema only. Loan-specific history and pending evidence admission
 * must be supplied by a future versioned transaction owner. */
export function verifyLoanV9Schema(session: ReadSession): Promise<void> {
  return verifySchema(session, 9);
}

async function requireIdleLoanFoundation(session: ReadSession): Promise<void> {
  if (await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) !== null ||
      await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) !== null) {
    throw new SqliteFoundationError('migration-pending');
  }
}

async function readReadyLoanFoundation(session: ReadSession) {
  // This slice verifies the complete unchanged V8 history under exact V9
  // physical schema. It intentionally does not admit a single Loan row,
  // receipt, pending intent or evidence until the next storage slice.
  return loadVerifiedV8SharedHistoryUnderOwnerSchema(session, async ownerSession => {
    await verifyLoanV9Schema(ownerSession);
    await requireIdleLoanFoundation(ownerSession);
    requireConsistent(await ownerSession.first('SELECT 1 FROM loan_create_evidence LIMIT 1', []) === null);
  });
}

/** Synthetic migration foundation only, no raw write API or live opener.
 * Accept empty V0, exact verified idle V8 or exact V9 containing only the
 * prior verified history. Do not skip versions, resolve pending intents,
 * admit Loan creation, or open a second financial database. */
export function createGuardedLoanFixtureDatabase(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, LOAN_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 9) { await readReadyLoanFoundation(session); return; }
      requireConsistent(version === 8);
      await verifyWalletV8Schema(session);
      await requireIdleLoanFoundation(session);
      await loadVerifiedV8SharedHistory(session);
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 9);
      await readReadyLoanFoundation(session);
    },
  });
  return Object.freeze({ initialize: database.initialize,
    readPriorHistory: () => database.write(readReadyLoanFoundation), close: database.close });
}

/** Exact schema only. A future V10 owner must separately verify full
 * Investment history and both pending lanes in its serialized operation. */
export function verifyInvestmentV10Schema(session: ReadSession): Promise<void> {
  return verifySchema(session, paymentReminderSessionVersion(session) ?? 10);
}

async function readReadyInvestmentFoundation(session: ReadSession) {
  // Preserve the entire verified V9 history on actual V10 physical schema.
  // No Investment receipt, account, evidence or pending intent is admitted
  // by this migration-only foundation.
  return loadVerifiedV9SharedHistoryUnderOwnerSchema(session, async ownerSession => {
    await verifyInvestmentV10Schema(ownerSession);
    await requireIdleLoanFoundation(ownerSession);
    requireConsistent(await ownerSession.first('SELECT 1 FROM investment_create_evidence LIMIT 1', []) === null);
  });
}

/** Synthetic migration foundation only: empty V0, exact idle verified V9
 * or pristine V10 with prior history. No raw writer, auto-recovery,
 * skipped versions, real financial data or native registration. */
export function createGuardedInvestmentFixtureDatabase(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, INVESTMENT_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version === 0) return;
      if (version === 10) { await readReadyInvestmentFoundation(session); return; }
      requireConsistent(version === 9);
      await verifyLoanV9Schema(session);
      await requireIdleLoanFoundation(session);
      await loadVerifiedV9SharedHistory(session);
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 10);
      await readReadyInvestmentFoundation(session);
    },
  });
  return Object.freeze({ initialize: database.initialize,
    readPriorHistory: () => database.write(readReadyInvestmentFoundation), close: database.close });
}

/** Selected development bootstrap only. The manager checks empty V0 and runs
 * every original migration in one BEGIN IMMEDIATE transaction. No existing
 * checkpoint (or even V10) is admitted here; populated V10 uses its exact owner.
 * Expose no financial write or read session from this initialization capability. */
export function createFreshV10DevelopmentDatabase(open: () => Promise<SqliteDriver>, currency: CurrencyCode, effectiveDate: string) {
  const command = prepareCashCreate({ kind: 'cash', name: 'Cash', currency, openingAmount: '0', effectiveDate,
    operationKey: 'create:default-cash:v1', accountId: 'account:default-cash:v1', opening: null });
  const database = createFreshBootstrapSqliteDatabase(open, INVESTMENT_MIGRATIONS, {
    async beforeMigrations(session, version) {
      requireConsistent(version === 0);
      // Repeat the manager's empty-schema precondition at this narrow policy
      // boundary, inside the same write transaction as all migration bytes.
      requireConsistent(await session.first("SELECT name FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' LIMIT 1", []) === null);
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 10);
      await readReadyInvestmentFoundation(session); // Exact schema, quick check, FK and verified prior foundation.
      requireConsistent((await session.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys === 1);
      const integrity = await session.all<{ integrity_check: string }>('PRAGMA integrity_check', []);
      requireConsistent(integrity.length === 1 && integrity[0].integrity_check === 'ok');
      // Trusted schema names come only from the unchanged migration plan.
      // This real pre-provisioning invariant must precede the trusted write.
      for (const table of expectedSchema(10).values()) {
        if (table.type === 'table') requireConsistent(await session.first(`SELECT 1 FROM ${table.name} LIMIT 1`, []) === null);
      }
    },
  }, {
    async write(session) {
      const result = await writeCashCreateInSession(session, command,
        { kind: 'new-or-replay', rawName: 'Cash', rawOpeningAmount: '0' });
      requireConsistent(result.status === 'created' && result.accountId === command.account.id);
    },
    async verify(session) {
      await verifySchema(session, 10);
      requireConsistent((await session.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys === 1);
      const integrity = await session.all<{ integrity_check: string }>('PRAGMA integrity_check', []);
      requireConsistent(integrity.length === 1 && integrity[0].integrity_check === 'ok');
      const verified = await loadVerifiedV10SharedHistory(session);
      requireConsistent(verified.history.accounts.length === 1 && verified.history.events.length === 0 &&
        verified.receipts.length === 1 && verified.projection.accounts.length === 1);
      const account = verified.history.accounts[0], receipt = verified.receipts[0], balance = verified.projection.accounts[0];
      requireConsistent(account.id === command.account.id && account.name === 'Cash' && account.type === 'cash' &&
        account.status === 'active' && account.currency === currency && balance.accountId === account.id &&
        balance.balance.currency === currency && balance.balance.minorUnits === 0 &&
        receipt.operation_key === command.operationKey && receipt.result_account_id === account.id &&
        receipt.canonical_payload === command.canonicalPayload);
      for (const table of expectedSchema(10).values()) {
        if (table.type === 'table' && table.name !== 'accounts' && table.name !== 'account_create_operations') {
          requireConsistent(await session.first(`SELECT 1 FROM ${table.name} LIMIT 1`, []) === null);
        }
      }
    },
  });
  return Object.freeze({ initialize: database.initialize, close: database.close });
}

/** C8b: exact old-version recovery manager. Unlike the existing migration
 * fixtures, this cannot initialize a different version or migrate an empty
 * file. The exclusive orchestrator exposes recovery, never its write API. */
export function createExactSharedRecoveryDatabase(open: () => Promise<SqliteDriver>, version: 3 | 4 | 5) {
  async function verify(session: ReadSession, actual: number): Promise<void> {
    requireConsistent(actual === version);
    await verifySchema(session, version);
    if (version === 3) await inspectSharedAccountJournalInSession(session);
    else if (version === 4) await inspectSharedV4AccountJournalInSession(session);
    else {
      await inspectSharedV5AccountJournalInSession(session);
      await inspectBankLifecycleInSession(session);
    }
  }
  const migrations = version === 3 ? ACCOUNT_JOURNAL_MIGRATIONS : version === 4 ? BANK_LIFECYCLE_MIGRATIONS : BANK_LIFECYCLE_JOURNAL_MIGRATIONS;
  return createSqliteDatabase(open, migrations, { beforeMigrations: verify, afterMigrations: verify });
}

export type AccountUpgradeSourceVersion = 0 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** One guarded checkpoint for the isolated C8 orchestrator. Reuse the same
 * migration bytes, exact schema/history verification and postflight as the
 * existing fixtures, but bind the expected source inside BEGIN IMMEDIATE.
 * A discovery/open race must not take the fresh-file or already-target
 * branch of a more permissive fixture. No read/write session is exposed. */
export function createGuardedAccountCheckpointDatabase(open: () => Promise<SqliteDriver>, from: AccountUpgradeSourceVersion) {
  const target = from === 0 || from === 2 ? 3 : from + 1;
  const migrations = target === 3 ? ACCOUNT_JOURNAL_MIGRATIONS : target === 4 ? BANK_LIFECYCLE_MIGRATIONS :
    target === 5 ? BANK_LIFECYCLE_JOURNAL_MIGRATIONS : target === 6 ? CREDIT_CARD_MIGRATIONS :
    target === 7 ? OUTSTANDING_CARD_MIGRATIONS : target === 8 ? WALLET_MIGRATIONS :
    target === 9 ? LOAN_MIGRATIONS : INVESTMENT_MIGRATIONS;
  function idle(state: { status: string }): void {
    if (state.status !== 'empty') throw new SqliteFoundationError('migration-pending');
  }
  const database = createSqliteDatabase(open, migrations, {
    async beforeMigrations(session, actual) {
      requireConsistent(actual === from && migrations.length === target);
      if (from === 0) return; // Manager rejects nonempty V0 in the same transaction.
      await verifySchema(session, from);
      switch (from) {
        case 2:
          await verifyCashHistory(session);
          idle(await inspectCashJournalInSession(session));
          break;
        case 3: idle(await inspectSharedAccountJournalInSession(session)); break;
        case 4: idle(await inspectSharedV4AccountJournalInSession(session)); break;
        case 5:
          idle(await inspectSharedV5AccountJournalInSession(session));
          idle(await inspectBankLifecycleInSession(session));
          break;
        case 6: {
          const pending = await inspectSharedV6AccountJournalInSession(session);
          idle(pending.create); idle(pending.bankLifecycle); break;
        }
        case 7: {
          const pending = await inspectSharedV7AccountJournalInSession(session);
          idle(pending.create); idle(pending.bankLifecycle); break;
        }
        case 8:
          await requireIdleLoanFoundation(session);
          await loadVerifiedV8SharedHistory(session); break;
        case 9:
          await requireIdleLoanFoundation(session);
          await loadVerifiedV9SharedHistory(session); break;
      }
    },
    async afterMigrations(session, actual) {
      requireConsistent(actual === target);
      switch (target) {
        case 3: await verifyV3Foundation(session, inspectSharedAccountJournalInSession); break;
        case 4: await verifySchema(session, 4); idle(await inspectSharedV4AccountJournalInSession(session)); break;
        case 5:
          await verifySchema(session, 5);
          idle(await inspectSharedV5AccountJournalInSession(session));
          idle(await inspectBankLifecycleInSession(session)); break;
        case 6: await verifySchema(session, 6); await verifyPristineCreditCardV6History(session); break;
        case 7: await readReadyV7History(session); break;
        case 8: await readReadyV8History(session); break;
        case 9: await readReadyLoanFoundation(session); break;
        case 10: await readReadyInvestmentFoundation(session); break;
        default: throw new SqliteFoundationError('unsupported-schema');
      }
    },
  });
  return Object.freeze({ initialize: database.initialize, close: database.close, target });
}

/** Exact physical V11 schema; never masks the reminder table from V10 gates. */
export function verifyPaymentRemindersV11Schema(session: ReadSession): Promise<void> {
  return verifySchema(session, 11);
}

/** Trusted backup descriptor; returns copies, never reads archive-supplied SQL. */
export function paymentReminderBackupSchema(): readonly SchemaRow[] {
  return [...expectedSchema(11).values()].map(row => ({ ...row })).sort((a, b) => a.name.localeCompare(b.name));
}

// The only variable identifiers below come from the canonical V11 DDL after
// exact verification. Compare storage classes and bytes, including embedded NULs.
// This in-memory comparison is deliberately limited to small disposable fixtures.
async function fixtureRows(session: ReadSession): Promise<string> {
  const image = [];
  for (const table of expectedSchema(11).values()) {
    if (table.type !== 'table') continue;
    const columns = await session.all<{ name: string }>('PRAGMA main.table_info(' + table.name + ')', []);
    requireConsistent(columns.length > 0);
    const cells = columns.map(({ name }, i) => {
      requireConsistent(/^[a-z_][a-z0-9_]*$/.test(name));
      return 'typeof("' + name + '") t' + i + ',hex("' + name + '") v' + i;
    });
    image.push(await session.all('SELECT rowid,' + cells.join(',') + ' FROM main.' + table.name + ' ORDER BY rowid', []));
  }
  return JSON.stringify(image);
}

async function requireFixtureChecks(session: ReadSession): Promise<void> {
  requireConsistent((await session.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys === 1);
  requireConsistent((await session.first<{ ignore_check_constraints: number }>('PRAGMA ignore_check_constraints', []))?.ignore_check_constraints === 0);
  requireConsistent(await session.first('SELECT 1 FROM sqlite_temp_schema LIMIT 1', []) === null);
}

/** Exact physical V12 only. Never use this to admit V12 to a V11 reader. */
export async function verifyMaintenanceV12Schema(session: ReadSession): Promise<void> {
  await requireFixtureChecks(session);
  await verifySchema(session, 12);
}

export async function verifyMaintenanceV13Schema(session: ReadSession): Promise<void> {
  await requireFixtureChecks(session);
  await verifySchema(session, 13);
}

/** Takes ownership of one exclusively held disposable fixture. No path, opener,
 * reusable manager or retries. Resolve uncertain outcomes on an independent handle. */
export async function migrateDisposableV11ToV12(fixture: Readonly<{
  kind: 'disposable-synthetic'; maintenance: 'idle'; driver: SqliteDriver;
}>): Promise<void> {
  requireConsistent(fixture.kind === 'disposable-synthetic' && fixture.maintenance === 'idle');
  let before: string | undefined;
  const db = createSqliteDatabase(async () => fixture.driver, ISOLATED_RECEIPT_MIGRATIONS, {
    async beforeMigrations(session, version) {
      requireConsistent(version === 11);
      await requireFixtureChecks(session);
      await withPaymentReminderSession(session, verifyPaymentRemindersV11Schema, async scoped => {
        const pending = await inspectSharedV10AccountJournalInSession(scoped);
        if (pending.create.status !== 'empty' || pending.bankLifecycle.status !== 'empty') {
          throw new SqliteFoundationError('migration-pending');
        }
        await verifyReminderRecordsForBackup(scoped, createV10HistoryReminderTargetVerifier(verifyPaymentRemindersV11Schema));
      });
      before = await fixtureRows(session);
    },
    async afterMigrations(session, version) {
      requireConsistent(version === 12);
      await verifyMaintenanceV12Schema(session);
      requireConsistent(await session.first('SELECT 1 FROM reset_operation_receipts LIMIT 1', []) === null);
      requireConsistent(before === await fixtureRows(session));
    },
  });
  try { await db.initialize(); } finally { await db.close(); }
}
