import { ImportPlanChangedError, planCashImport } from '../../data/records/import-plan';
import type { FinancialRecord } from '../../data/records/mapping';
import type { PreferenceSnapshot } from '../../data/backup/preference-keys';
import type { CashCreateCommand } from '../../domain/accounts/cash/create-command';
import type { DatabaseSnapshot } from '../../data/backup/snapshot';
import { createSharedV11ReminderOwner, createSharedV12ReminderOwner, createSharedV13ReminderOwner } from '../../data/accounts/shared-v11-reminder-owner';
import { migrateOwnedV12Identity } from '../../data/sqlite/maintenance-identity-v13';
import type { FreshEnrollment, createFreshEnrollment } from './native-installation-identity';
import { isUnattemptedReset, validateMaintenanceIntent, type MaintenanceIntent } from '../../data/maintenance/coordinator';
import { createPaymentReminderService, type ReminderPreferencePort, type ReminderSchedulingPort } from '../../features/accounts/application/payment-reminder-service';
import { createCashJournal } from '../../data/accounts/cash-journal';
import { createCashRepository } from '../../data/accounts/cash-repository';
import { createSharedAccountJournal, createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../data/accounts/bank-lifecycle-journal';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV7AccountOwner, createIsolatedSharedV8AccountOwner,
  createIsolatedSharedV9AccountOwner, createIsolatedSharedV10AccountOwner } from '../../data/accounts/shared-v6-account-journal';
import { createGuardedLegacyRecoveryDatabase, createExactSharedRecoveryDatabase, createGuardedAccountCheckpointDatabase, createFreshV10DevelopmentDatabase,
  type AccountUpgradeSourceVersion } from '../../data/sqlite/account-upgrade';
import { SqliteFoundationError, type SqliteDriver } from '../../data/sqlite/database';
import { createSharedV10AccountRuntime, verifySharedV10Rows, verifySharedV10Result } from '../../features/accounts/application/shared-v10-account-runtime';
import { localCalendarToday } from '../../features/accounts/calendar-date-draft';
import type { CreateJournalState, SharedV10AccountRow, SharedV10CreateCommand } from '../../features/accounts/application/shared-v6-account-repository';
import type { BankLifecycleJournal, BankLifecycleJournalState } from '../../features/accounts/application/bank-lifecycle-journal';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';

type ReminderService = ReturnType<typeof createPaymentReminderService>;
export type ReminderSchedulerFactory = (repository: ReminderPreferencePort) => ReminderSchedulingPort;

type StoredVersion = Exclude<AccountUpgradeSourceVersion, 0> | 10 | 11 | 12 | 13;
type Version = AccountUpgradeSourceVersion | 10 | 11 | 12 | 13;
type CreateState = Exclude<CreateJournalState<SharedV10CreateCommand>, { status: 'empty' }>;
type BankState = Exclude<BankLifecycleJournalState, { status: 'empty' }>;
type Pending = Readonly<{ lane: 'create'; state: CreateState }> | Readonly<{ lane: 'bank-lifecycle'; state: BankState }>;
type RecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';
export type UpgradeSnapshot =
  Readonly<{ status: 'idle' | 'probing' | 'closed'; version: null }> |
  Readonly<{ status: 'validating'; version: StoredVersion }> |
  Readonly<{ status: 'migrating'; version: AccountUpgradeSourceVersion | 10 | 11 | 12; target: number }> |
  Readonly<{ status: 'recovery'; version: StoredVersion; pending: Pending; busy: boolean }> |
  Readonly<{ status: 'maintenance-recovery'; version: 13; operationId: string; databaseId: string;
    phase: MaintenanceIntent['phase']; generation: number; advanced: boolean }> |
  Readonly<{ status: 'continue-required'; version: Version }> |
  Readonly<{ status: 'ready'; version: 10; rows: readonly SharedV10AccountRow[] }> |
  Readonly<{ status: 'inspection-required' | 'blocked' | 'terminal'; version: Version | null }>;
type Open = () => Promise<SqliteDriver>;
export type VerifiedCurrencyAdmission = <T>(work: (currency: CurrencyCode) => Promise<T>) => Promise<T>;
export const V10_DEFAULT_CASH_STARTUP_POLICY = 'atomic-default-cash-v1-or-exact-v10' as const;
type Runtime = ReturnType<typeof createSharedV10AccountRuntime>;
// Lifecycle and raw command admission stay private to the composition owner.
export type IntegratedV10Runtime = Omit<Runtime, 'initialize' | 'close' | 'manageBank'>;
export type IntegratedV10Snapshot = UpgradeSnapshot | Readonly<{
  status: 'runtime'; version: 10; runtime: IntegratedV10Runtime; value: ReturnType<Runtime['getSnapshot']>;
}>;
type CreatePort<C extends SharedV10CreateCommand> = Readonly<{
  commit(command: C): Promise<CreateJournalState<C>>;
  cancel(command: C): Promise<void>;
  acknowledge(command: C): Promise<void>;
  list(): Promise<readonly SharedV10AccountRow[]>;
}>;
type Both<C extends SharedV10CreateCommand> = Readonly<{ create: CreateJournalState<C>; bankLifecycle?: BankLifecycleJournalState }>;
type RecoveryOwner = Readonly<{
  initialize(): Promise<void>;
  close(): Promise<void>;
  observe(): Promise<Pending | null>;
  apply(action: Exclude<RecoveryAction, 'inspect'>, expected: Pending): Promise<boolean>;
  list(): Promise<readonly SharedV10AccountRow[]>;
  reminders?: ReminderPreferencePort;
  captureBackup?: () => Promise<DatabaseSnapshot>;
  importCash?: (command: CashCreateCommand) => Promise<void>;
  createRuntime?: (clock: () => Date) => Runtime;
  admitCompletedMaintenance?: ReturnType<typeof createSharedV13ReminderOwner>['admitCompletedMaintenance'];
  admitUnattemptedMaintenance?: ReturnType<typeof createSharedV13ReminderOwner>['admitUnattemptedMaintenance'];
  claimCommittedRecovery?: ReturnType<typeof createSharedV13ReminderOwner>['claimCommittedRecovery'];
  inspectMaintenanceIdentity?: ReturnType<typeof createSharedV13ReminderOwner>['inspectMaintenanceIdentity'];
  claimMaintenance?: ReturnType<typeof createSharedV13ReminderOwner>['claimMaintenance'];
  inspectMaintenanceRecovery?: ReturnType<typeof createSharedV13ReminderOwner>['inspectMaintenanceRecovery'];
}>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function requireUpgrade(value: unknown): asserts value {
  if (!value) throw new SqliteFoundationError('unsupported-schema');
}
function pendingOf<C extends SharedV10CreateCommand>(observation: Both<C>): Pending | null {
  const { create, bankLifecycle } = observation;
  if (create.status !== 'empty') {
    requireUpgrade(!bankLifecycle || bankLifecycle.status === 'empty');
    return Object.freeze({ lane: 'create', state: create });
  }
  return bankLifecycle && bankLifecycle.status !== 'empty' ? Object.freeze({ lane: 'bank-lifecycle', state: bankLifecycle }) : null;
}
function allowed(action: RecoveryAction, pending: Pending): boolean {
  return action === 'inspect' || (action === 'acknowledge' ? pending.state.status === 'committed' :
    (action === 'resume' || action === 'cancel') && pending.state.status === 'prepared');
}

/** Narrow typed retained-operation adapter: callers never supply a new
 * command to a prior-version repository. Re-read the actual canonical slot
 * before dispatch and verify the committed list before clearing a marker. */
function bind<C extends SharedV10CreateCommand>(lifetime: Pick<RecoveryOwner, 'initialize' | 'close'>,
    journal: CreatePort<C>, inspect: () => Promise<Both<C>>, bank?: BankLifecycleJournal): RecoveryOwner {
  return Object.freeze({
    initialize: lifetime.initialize, close: lifetime.close,
    observe: async () => pendingOf(await inspect()),
    list: async () => verifySharedV10Rows(await journal.list()),
    async apply(action: Exclude<RecoveryAction, 'inspect'>, expected: Pending): Promise<boolean> {
      const observation = await inspect();
      if (!same(pendingOf(observation), expected) || !allowed(action, expected)) return false;
      if (expected.lane === 'create') {
        const actual = observation.create;
        requireUpgrade(actual.status !== 'empty');
        if (action === 'resume') {
          const result = await journal.commit(actual.command);
          requireUpgrade(result.status === 'committed' && result.accountId === actual.command.accountId && same(result.command, actual.command));
        } else if (action === 'cancel') await journal.cancel(actual.command);
        else {
          requireUpgrade(actual.status === 'committed');
          verifySharedV10Result(await journal.list(), actual.command, actual.accountId);
          await journal.acknowledge(actual.command);
        }
      } else {
        const actual = observation.bankLifecycle;
        requireUpgrade(bank && actual && actual.status !== 'empty');
        if (action === 'resume') {
          const result = await bank.commit(actual.command);
          requireUpgrade(result.status === 'committed' && same(result.command, actual.command));
        } else if (action === 'cancel') await bank.cancel(actual.command);
        else {
          requireUpgrade(actual.status === 'committed');
          const matches = (await journal.list()).filter(row => row.account.id === actual.command.accountId);
          requireUpgrade(matches.length === 1);
          const row = matches[0];
          requireUpgrade(same({ account: row.account, balance: row.balance, revision: row.bankRevision, paymentModes: row.paymentModes }, actual.snapshot));
          await bank.acknowledge(actual.command);
        }
      }
      return true;
    },
  });
}
function exactOwner(version: StoredVersion, open: Open, enrollment?: FreshEnrollment | null,
    recoveryIntent?: MaintenanceIntent): RecoveryOwner {
  if (version === 2) {
    const database = createGuardedLegacyRecoveryDatabase(open), journal = createCashJournal(database);
    return bind(database, { ...journal, list: async () => (await createCashRepository(database).list()).map(row =>
      Object.freeze({ ...row, paymentModes: Object.freeze([]) })) }, async () => ({ create: await journal.inspect() }));
  }
  if (version === 3 || version === 4 || version === 5) {
    const database = createExactSharedRecoveryDatabase(open, version);
    const journal = version === 3 ? createSharedAccountJournal(database) : version === 4 ?
      createSharedV4AccountJournal(database) : createSharedV5AccountJournal(database);
    const bank = version === 5 ? createBankLifecycleJournal(database) : undefined;
    return bind(database, journal, async () => ({ create: await journal.inspect(), bankLifecycle: await bank?.inspect() }), bank);
  }
  // Keep generic command inference exact in every version, not a cast
  // that would grant a later command to an earlier repository.
  switch (version) {
    case 6: { const j = createIsolatedSharedV6AccountOwner(open); return bind(j, j, j.inspect, j.bankLifecycle); }
    case 7: { const j = createIsolatedSharedV7AccountOwner(open); return bind(j, j, j.inspect, j.bankLifecycle); }
    case 8: { const j = createIsolatedSharedV8AccountOwner(open); return bind(j, j, j.inspect, j.bankLifecycle); }
    case 9: { const j = createIsolatedSharedV9AccountOwner(open); return bind(j, j, j.inspect, j.bankLifecycle); }
    case 11: {
      const j = createSharedV11ReminderOwner(open);
      return Object.freeze({ ...bind(j, j, j.inspect, j.bankLifecycle), reminders: j.reminders, captureBackup: j.captureBackup, importCash: j.importCash,
        createRuntime: (clock: () => Date) => createSharedV10AccountRuntime(j, clock) });
    }
    case 12: {
      const j = createSharedV12ReminderOwner(open);
      return Object.freeze({ ...bind(j, j, j.inspect, j.bankLifecycle), reminders: j.reminders, captureBackup: j.captureBackup, importCash: j.importCash,
        createRuntime: (clock: () => Date) => createSharedV10AccountRuntime(j, clock) });
    }
    case 13: {
      requireUpgrade(enrollment);
      const j = createSharedV13ReminderOwner(open, enrollment, recoveryIntent);
      return Object.freeze({ ...bind(j, j, j.inspect, j.bankLifecycle), reminders: j.reminders, captureBackup: j.captureBackup, importCash: j.importCash,
        admitCompletedMaintenance: j.admitCompletedMaintenance, admitUnattemptedMaintenance: j.admitUnattemptedMaintenance,
        claimCommittedRecovery: j.claimCommittedRecovery, inspectMaintenanceIdentity: j.inspectMaintenanceIdentity, claimMaintenance: j.claimMaintenance, inspectMaintenanceRecovery: j.inspectMaintenanceRecovery,
        createRuntime: (clock: () => Date) => createSharedV10AccountRuntime(j, clock) });
    }
    case 10: {
      const j = createIsolatedSharedV10AccountOwner(open);
      return Object.freeze({ ...bind(j, j, j.inspect, j.bankLifecycle),
        createRuntime: (clock: () => Date) => createSharedV10AccountRuntime(j, clock) });
    }
  }
}
const claimed = new WeakSet<Open>();

/** Synthetic C8b composition only. The caller must own the exclusive file
 * capability; this module additionally excludes competing instances sharing
 * that exact capability. It cannot prove aliases of a physical path or
 * cross-process exclusivity. C8c must bind a single native composition root.
 * No runtime/editor/new-write port is exposed in this migration slice. */
export function createIsolatedAccountUpgradeOrchestrator(open: Open) {
  const core = createUpgradeOwner(open);
  // Keep the prior migration-only contract, including its snapshot type.
  return Object.freeze({ ...core, getSnapshot(): UpgradeSnapshot {
    const view = core.getSnapshot();
    requireUpgrade(view.status !== 'runtime');
    return view;
  },
    continueUpgrade: (expected: UpgradeSnapshot) => core.continueUpgrade(expected),
    inspect: (expected: UpgradeSnapshot) => core.inspect(expected),
    recover: (action: RecoveryAction, expected: UpgradeSnapshot) => core.recover(action, expected),
  });
}

/** Explicit isolated C8c candidate. Same exclusive capability and exact V10
 * repository; no registered route or native file opener. */
export function createIsolatedV10AccountComposition(open: Open, clock: () => Date = () => new Date()) {
  return createUpgradeOwner(open, clock);
}

/** Selected development file only: admit empty storage or exact V10, never
 * authorize migration of a retained checkpoint (including an interrupted bootstrap). */
export function createV10DevelopmentAccountComposition(open: Open, withCurrency: VerifiedCurrencyAdmission,
    clock: () => Date = () => new Date()) {
  return Object.freeze({ ...createUpgradeOwner(open, clock, true, withCurrency), startupPolicy: V10_DEFAULT_CASH_STARTUP_POLICY });
}

/** Live additive V11 owner; V10 financial semantics and fresh Cash bootstrap
 * are retained, then idle V10 migrates atomically before runtime selection. */
export const V11_REMINDER_STARTUP_POLICY = 'atomic-default-cash-v1-v11-reset-part1-v10' as const;
export function createV11DevelopmentAccountComposition(open: Open, withCurrency: VerifiedCurrencyAdmission,
    scheduler: ReminderSchedulerFactory, clock: () => Date = () => new Date(),
    enrollment?: () => Promise<ReturnType<typeof createFreshEnrollment>>,
    pendingIntent?: (databaseId: string) => Promise<MaintenanceIntent | null>,
    recordAbandonment?: (intent: MaintenanceIntent) => Promise<void>) {
  return Object.freeze({ ...createUpgradeOwner(open, clock, true, withCurrency, scheduler, enrollment, pendingIntent, recordAbandonment), startupPolicy: V11_REMINDER_STARTUP_POLICY });
}

function createUpgradeOwner(open: Open, clock?: () => Date, developmentOnly = false, withCurrency?: VerifiedCurrencyAdmission,
    reminderScheduler?: ReminderSchedulerFactory, enrollmentFactory?: () => Promise<ReturnType<typeof createFreshEnrollment>>,
    pendingIntent?: (databaseId: string) => Promise<MaintenanceIntent | null>,
    recordAbandonment?: (intent: MaintenanceIntent) => Promise<void>) {
  let snapshot: IntegratedV10Snapshot = Object.freeze({ status: 'idle', version: null });
  let backupBusy = false, maintenanceBusy = false, maintenanceRuntimePrepared = false;
  let reminderBusy = false, reminderService: ReminderService | null = null;
  let working = false, terminal = false, ownsCapability = false, connected = false;
  let owner: RecoveryOwner | undefined;
  let activeOwnerVersion: StoredVersion | null = null;
  let runtime: Runtime | undefined, unsubscribeRuntime: (() => void) | undefined;
  let reads = 0;
  let revoke: (() => void) | undefined;
  const listeners = new Set<() => void>();
  function publish(value: IntegratedV10Snapshot): void {
    snapshot = Object.freeze(value);
    for (const listener of [...listeners]) { try { listener(); } catch { /* isolate observers */ } }
  }
  // One non-reusable permit per probe/checkpoint/exact owner. Even if a
  // database manager could lazily reopen after close, its old permit cannot.
  function permit(): Open {
    requireUpgrade(!connected && !revoke && ownsCapability && !terminal);
    let unused = true, retired = false;
    revoke = () => { retired = true; };
    return async () => {
      requireUpgrade(unused && !retired && !terminal && !connected);
      unused = false; connected = true;
      let raw: SqliteDriver;
      try { raw = await open(); }
      catch { terminal = true; throw new SqliteFoundationError('unusable'); }
      let closed = false;
      const live = () => requireUpgrade(!closed && !retired && !terminal);
      return Object.freeze({
        async exec(sql: string) {
          live();
          try { await raw.exec(sql); }
          catch (error) { if (sql === 'ROLLBACK') terminal = true; throw error; }
        },
        first: <T>(sql: string, params: Parameters<SqliteDriver['first']>[1]) => { live(); return raw.first<T>(sql, params); },
        all: <T>(sql: string, params: Parameters<SqliteDriver['all']>[1]) => { live(); return raw.all<T>(sql, params); },
        run: (sql: string, params: Parameters<SqliteDriver['run']>[1]) => { live(); return raw.run(sql, params); },
        async close() {
          if (closed) return;
          closed = true;
          try { await raw.close(); connected = false; }
          catch { terminal = true; throw new SqliteFoundationError('unusable'); }
        },
      });
    };
  }
  function retire(): void { revoke?.(); revoke = undefined; }
  async function closeOwner(): Promise<void> {
    if (runtime) {
      requireUpgrade(reads === 0 && runtime.close());
      unsubscribeRuntime?.(); unsubscribeRuntime = undefined; runtime = undefined;
    }
    const current = owner;
    owner = undefined;
    activeOwnerVersion = null;
    retire();
    if (current) await current.close();
    requireUpgrade(!connected);
  }
  async function probe(): Promise<Version> {
    const start = permit();
    let driver: SqliteDriver | undefined;
    try {
      driver = await start();
      // No initialization/migration manager and no financial writes.
      await driver.exec('BEGIN');
      try {
        const actual = (await driver.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
        requireUpgrade(actual === 0 || actual === 2 || actual === 3 || actual === 4 || actual === 5 ||
          actual === 6 || actual === 7 || actual === 8 || actual === 9 || actual === 10 || (reminderScheduler && (actual === 11 || actual === 12 || (enrollmentFactory && actual === 13))));
        if (actual === 0) requireUpgrade(await driver.first("SELECT name FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' LIMIT 1", []) === null);
        await driver.exec('COMMIT');
        return actual;
      } catch (error) { await driver.exec('ROLLBACK'); throw error; }
    } finally {
      retire();
      if (driver) await driver.close();
    }
  }
  async function checkpoint(from: AccountUpgradeSourceVersion): Promise<void> {
    const database = createGuardedAccountCheckpointDatabase(permit(), from);
    try {
      publish({ status: 'migrating', version: from, target: database.target });
      await database.initialize();
    } finally { retire(); await database.close(); }
    requireUpgrade(!connected && !terminal);
  }
  async function observe(version: StoredVersion, current: RecoveryOwner): Promise<boolean> {
    const pending = await current.observe();
    if (pending) { publish({ status: 'recovery', version, pending, busy: false }); return true; }
    if (version === 10) { publish({ status: 'ready', version, rows: await current.list() }); return true; }
    return false;
  }
  async function installRuntime(current: RecoveryOwner, runtimeClock: () => Date, version: StoredVersion): Promise<boolean> {
    requireUpgrade(current.createRuntime && !runtime);
    const next = current.createRuntime(runtimeClock);
    runtime = next;
    requireUpgrade(await next.initialize());
    requireUpgrade(!terminal && !next.getSnapshot().busy);
    const live = () => !terminal && runtime === next && snapshot.status === 'runtime';
    activeOwnerVersion = version;
    const financialAccess = () => live() && !reminderBusy && !backupBusy && !maintenanceBusy;
    if (current.reminders && reminderScheduler) {
      let scheduler: ReminderSchedulingPort;
      try { scheduler = reminderScheduler(current.reminders); }
      catch {
        scheduler = { async reconcile(accountId) { return { status: 'retry-required', accountId, reason: 'observation', scheduled: 0, cancelled: 0 }; },
          async requestPermission() { return { status: 'retry-required' }; } };
      }
      const service = createPaymentReminderService(current.reminders, scheduler);
      async function access<T>(work: () => Promise<T>): Promise<T> {
        const state = next.getSnapshot();
        if (!financialAccess() || state.status !== 'ready' || state.busy || state.editor || state.recovery || state.bankRecovery ||
            state.management.status === 'pending' || state.bankManagement?.status === 'pending') throw new Error('Reminders unavailable');
        reminderBusy = true;
        try { return await work(); } finally { reminderBusy = false; }
      }
      reminderService = Object.freeze({
        load: id => access(() => service.load(id)), save: command => access(() => service.save(command)),
        reconcile: id => access(() => service.reconcile(id)), requestPermission: id => access(() => service.requestPermission(id)),
      });
    }
    const port = Object.freeze<IntegratedV10Runtime>({
      version: next.version, getSnapshot: next.getSnapshot, subscribe: next.subscribe,
      getOverview: preferences => live() ? next.getOverview(preferences) : null,
      async readHistory(id, revision) {
        if (!financialAccess()) return null;
        reads++;
        try {
          const history = await next.readHistory(id, revision);
          return live() ? history : null;
        } finally {
          reads--;
          if (terminal) sync(); // A read can hit a terminal storage rollback without a runtime publication.
        }
      },
      refresh: () => financialAccess() ? next.refresh() : Promise.resolve(false),
      attachEditor: context => financialAccess() ? next.attachEditor(context) : null,
      recover: (action, expected) => financialAccess() ? next.recover(action, expected) : Promise.resolve(false),
      recoverBank: (action, expected) => financialAccess() ? next.recoverBank(action, expected) : Promise.resolve(false),
      manageCash: (command, revision) => financialAccess() ? next.manageCash(command, revision) : Promise.resolve(false),
      manageBankMetadata: (intent, revision) => financialAccess() ? next.manageBankMetadata(intent, revision) : Promise.resolve(false),
      manageBankPaymentMode: (intent, revision) => financialAccess() ? next.manageBankPaymentMode(intent, revision) : Promise.resolve(false),
    });
    function sync() {
      if (terminal) publish({ status: 'terminal', version: 10 });
      else if (runtime === next) publish({ status: 'runtime', version: 10, runtime: port, value: next.getSnapshot() });
    }
    unsubscribeRuntime = next.subscribe(sync);
    sync();
    return true;
  }
  async function advance(migrate: boolean): Promise<boolean> {
    publish({ status: 'probing', version: null });
    let version = await probe();
    if (developmentOnly) requireUpgrade(version === 0 || version === 10 || (reminderScheduler && (version === 11 || version === 12 || (enrollmentFactory && version === 13))));
    const enrollment = enrollmentFactory ? await enrollmentFactory() : null;
    let fresh: FreshEnrollment | null = null;
    if (enrollment) {
      const marker = await enrollment.readMarker();
      if (version === 0) fresh = await enrollment.prepareFresh(true);
      else if (marker) {
        requireUpgrade(await enrollment.verify(marker));
        fresh = marker;
      } else requireUpgrade(version !== 13);
    }
    if (developmentOnly && version === 0) {
      requireUpgrade(withCurrency && clock);
      await withCurrency(async currency => {
        const effectiveDate = localCalendarToday(clock());
        requireUpgrade(effectiveDate);
        const database = createFreshV10DevelopmentDatabase(permit(), currency, effectiveDate);
        try {
          publish({ status: 'migrating', version: 0, target: 10 });
          await database.initialize();
        } finally { retire(); await database.close(); }
      });
      requireUpgrade(!connected && !terminal);
      version = await probe();
      requireUpgrade(version === 10);
    }
    if (reminderScheduler && version === 10) {
      const prior = exactOwner(10, permit());
      owner = prior;
      await prior.initialize();
      // Keep explicit V10 recovery accessible. Migrate on a later cold start
      // only after both lanes have been acknowledged or canceled.
      if (await prior.observe()) return installRuntime(prior, clock!, 10);
      await closeOwner();
      const upgraded = createSharedV11ReminderOwner(permit());
      try {
        publish({ status: 'migrating', version: 10, target: 11 });
        await upgraded.initialize();
      } finally { retire(); await upgraded.close(); }
      version = await probe();
      requireUpgrade(version === 11);
    }
    if (developmentOnly && reminderScheduler && version === 11) {
      const prior = exactOwner(11, permit());
      owner = prior;
      await prior.initialize();
      // Keep V11 recovery accessible; migrate after both lanes become idle
      // on a later cold start, as with the V10-to-V11 boundary.
      if (await prior.observe()) return installRuntime(prior, clock!, 11);
      await closeOwner();
      const upgraded = createSharedV12ReminderOwner(permit());
      try {
        publish({ status: 'migrating', version: 11, target: 12 });
        await upgraded.initialize();
      } finally { retire(); await upgraded.close(); }
      version = await probe();
      requireUpgrade(version === 12);
    }
    if (developmentOnly && reminderScheduler && version === 12 && fresh) {
      const prior = exactOwner(12, permit());
      owner = prior;
      await prior.initialize();
      if (await prior.observe()) return installRuntime(prior, clock!, 12);
      await closeOwner();
      publish({ status: 'migrating', version: 12, target: 13 });
      try { await migrateOwnedV12Identity(await permit()(), fresh); }
      finally { retire(); }
      version = await probe();
      requireUpgrade(version === 13);
    }
    if (version === 13) {
      requireUpgrade(fresh && pendingIntent);
      const intent = await pendingIntent(fresh.databaseId);
      if (intent) {
        // Existing committed receipt is necessary for restricted read-only
        // recovery admission. No startup intent authorizes a fresh mutation.
        validateMaintenanceIntent(intent);
        requireUpgrade(intent.scope === fresh.databaseId &&
          (intent.databaseAttempted === true || isUnattemptedReset(intent)));
        publish({ status: 'validating', version: 13 });
        const current = exactOwner(13, permit(), fresh, intent);
        owner = current;
        await current.initialize();
        if (isUnattemptedReset(intent)) {
          requireUpgrade(current.admitUnattemptedMaintenance && clock);
          await current.admitUnattemptedMaintenance(recordAbandonment);
          return installRuntime(current, clock, 13);
        }
        if (intent.phase === 'complete') {
          requireUpgrade(current.admitCompletedMaintenance && clock);
          await current.admitCompletedMaintenance();
          return installRuntime(current, clock, 13);
        }
        requireUpgrade(current.inspectMaintenanceRecovery);
        const verified = await current.inspectMaintenanceRecovery();
        publish({ status: 'maintenance-recovery', version: 13, ...verified });
        return true;
      }
    }
    for (;;) {
      if (version !== 0) {
        publish({ status: 'validating', version });
        const current = exactOwner(version, permit(), fresh);
        owner = current;
        await current.initialize();
        if ((version === 10 || version === 11 || version === 12 || version === 13) && clock) return installRuntime(current, clock, version);
        if (await observe(version, current)) return true;
        await closeOwner();
      }
      // A successful V10 observation always returns above.
      requireUpgrade(version !== 10 && version !== 11 && version !== 12 && version !== 13);
      if (!migrate) { publish({ status: 'continue-required', version }); return true; }
      await checkpoint(version);
      const expected = version === 0 || version === 2 ? 3 : version + 1;
      const actual = await probe();
      requireUpgrade(actual === expected);
      version = actual;
    }
  }
  async function failed(error: unknown): Promise<false> {
    const version = snapshot.version;
    if (error instanceof SqliteFoundationError && (error.code === 'unusable' || error.code === 'rollback')) terminal = true;
    try { await closeOwner(); }
    catch { terminal = true; }
    const inspectable = error instanceof SqliteFoundationError &&
      (error.code === 'transaction' || error.code === 'statement' || error.code === 'migration-pending');
    publish({ status: terminal ? 'terminal' : inspectable ? 'inspection-required' : 'blocked', version });
    return false;
  }
  async function run(migrate: boolean): Promise<boolean> {
    working = true;
    try { return await advance(migrate); }
    catch (error) { return await failed(error); }
    finally { working = false; }
  }
  function backupUnavailableReason(): string | null {
    const state = runtime?.getSnapshot();
    if (backupBusy || reminderBusy || maintenanceBusy || working || terminal || !ownsCapability || !owner?.captureBackup ||
        snapshot.status !== 'runtime' || !state || state.status !== 'ready' || state.busy || state.editor ||
        state.recovery || state.bankRecovery || reads || state.management.status === 'pending' ||
        state.bankManagement?.status === 'pending') return 'Account storage unavailable or busy. Close editors, resolve Account recovery, then retry Storage information.';
    return null;
  }
  return Object.freeze({
    backupUnavailableReason,
    async inspectMaintenanceIdentity() {
      if (backupUnavailableReason() || activeOwnerVersion !== 13 || !owner?.inspectMaintenanceIdentity) return null;
      try { return await owner.inspectMaintenanceIdentity(); } catch { return null; }
    },
    async claimCommittedRecovery() {
      if (working || terminal || maintenanceBusy || snapshot.status !== 'maintenance-recovery' || !owner?.claimCommittedRecovery) throw new Error('Recovery unavailable');
      maintenanceBusy = true;
      try { return await owner.claimCommittedRecovery(); }
      catch (error) { maintenanceBusy = false; throw error; }
    },
    async releaseMaintenanceRuntime() {
      if (!maintenanceBusy || !owner || !clock || working || terminal) throw new Error('Maintenance release unavailable');
      // Retire every old closure before publishing a fresh projection.
      unsubscribeRuntime?.(); unsubscribeRuntime = undefined;
      if (runtime && !runtime.close()) throw new Error('Runtime retirement unavailable');
      runtime = undefined; reminderService = null;
      maintenanceRuntimePrepared = false;
      await installRuntime(owner, clock, 13);
      maintenanceRuntimePrepared = true;
    },
    settleMaintenanceRuntime() {
      if (!maintenanceBusy || !maintenanceRuntimePrepared || terminal || working || snapshot.status !== 'runtime') {
        throw new Error('Maintenance settlement unavailable');
      }
      maintenanceBusy = false; maintenanceRuntimePrepared = false;
    },
    async inspectMaintenanceRecovery(expected: IntegratedV10Snapshot) {
      if (working || terminal || snapshot !== expected || expected.status !== 'maintenance-recovery' ||
          !owner?.inspectMaintenanceRecovery) return null;
      working = true;
      try {
        const value = await owner.inspectMaintenanceRecovery();
        if (snapshot !== expected || value.operationId !== expected.operationId ||
            value.databaseId !== expected.databaseId || value.generation !== expected.generation ||
            value.phase !== expected.phase || value.advanced !== expected.advanced) return null;
        return value;
      } catch { return null; } finally { working = false; }
    },
    /** Selected V13 owner only. Claim fences runtime and reminder scheduling
     * before draining its serialized database queue. No release is issued here. */
    async claimMaintenance() {
      const state = runtime?.getSnapshot();
      if (maintenanceBusy || backupBusy || reminderBusy || working || terminal || reads ||
          !ownsCapability || activeOwnerVersion !== 13 || snapshot.status !== 'runtime' ||
          !owner?.claimMaintenance || !state || state.status !== 'ready' || state.busy || state.editor ||
          state.recovery || state.bankRecovery || state.management.status === 'pending' ||
          state.bankManagement?.status === 'pending') throw new Error('Maintenance admission unavailable');
      maintenanceBusy = true;
      // Unverified financial or receipt observations retain quarantine.
      const claim = await owner.claimMaintenance();
      return Object.freeze({ ...claim,
        async cancelUnstarted(...args: Parameters<typeof claim.cancelUnstarted>) {
          await claim.cancelUnstarted(...args);
          maintenanceBusy = false;
        },
      });
    },
    async importCashRecords(records: FinancialRecord[], preferences: PreferenceSnapshot, expectedFingerprint: string) {
      const reason = backupUnavailableReason(); if (reason || !owner?.importCash) throw Error('Import admission unavailable');
      backupBusy = true; let attempted = false; const current = owner, importing = owner.importCash;
      try {
        const plan = planCashImport(records, await current.captureBackup!(), preferences, (clock ?? (() => new Date()))().toISOString());
        if (plan.fingerprint !== expectedFingerprint) throw new ImportPlanChangedError();
        for (const command of plan.commands) { attempted = true; await importing(command); }
        if (!await runtime!.refresh()) throw Error('Import projection unverified');
        return { created: plan.commands.length, duplicates: plan.duplicates };
      } catch (error) { if (!attempted) throw new ImportPlanChangedError(); await failed(error); throw Error('Import result uncertain. Inspect Account recovery before retrying.'); }
      finally { backupBusy = false; }
    },
    async captureBackup<T>(withPreferences: (work: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T> {
      const reason = backupUnavailableReason();
      if (reason) throw new Error(reason);
      backupBusy = true;
      const current = owner!;
      try { return await withPreferences(() => current.captureBackup!()); }
      finally { backupBusy = false; }
    },
    async reconcileReminders(): Promise<void> {
      if (maintenanceBusy || !reminderService || snapshot.status !== 'runtime' || !snapshot.value.rows) return;
      const ids = snapshot.value.rows.filter(row => row.account.type === 'credit-card' && row.account.status === 'active').map(row => row.account.id);
      for (const id of ids) {
        try {
          const loaded = await reminderService.load(id);
          if (loaded.status === 'loaded' && loaded.preferences.rules !== null) await reminderService.reconcile(id);
        } catch { return; } // A busy owner or unsupported native capability never blocks Account startup.
      }
    },
    getReminders: (): ReminderService | null => snapshot.status === 'runtime' && !terminal && !maintenanceBusy ? reminderService : null,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize(): Promise<boolean> {
      if (working || terminal || snapshot.status !== 'idle' || claimed.has(open)) return Promise.resolve(false);
      claimed.add(open); ownsCapability = true;
      return run(true);
    },
    continueUpgrade(expected: IntegratedV10Snapshot): Promise<boolean> {
      if (developmentOnly || working || terminal || !ownsCapability || snapshot !== expected || snapshot.status !== 'continue-required') return Promise.resolve(false);
      return run(true);
    },
    inspect(expected: IntegratedV10Snapshot): Promise<boolean> {
      if (backupBusy || reminderBusy || working || terminal || !ownsCapability || snapshot !== expected || snapshot.status !== 'inspection-required') return Promise.resolve(false);
      // Development inspection may retry empty-file bootstrap or exact V10 only;
      // advance() rejects every retained checkpoint before any migration.
      return run(developmentOnly); // Other reconciliation never permits migration.
    },
    async recover(action: RecoveryAction, expected: IntegratedV10Snapshot): Promise<boolean> {
      if (working || terminal || snapshot !== expected || snapshot.status !== 'recovery' || !owner || !allowed(action, snapshot.pending)) return false;
      const { version, pending } = snapshot, current = owner;
      working = true;
      publish({ status: 'recovery', version, pending, busy: true });
      try {
        const accepted = action === 'inspect' ? true : await current.apply(action, pending);
        if (!await observe(version, current)) {
          await closeOwner();
          publish({ status: 'continue-required', version });
        }
        return accepted;
      } catch (error) { return await failed(error); }
      finally { working = false; }
    },
    async close(): Promise<boolean> {
      if (backupBusy || reminderBusy || working || terminal || reads || snapshot.status === 'closed' ||
          (runtime && (runtime.getSnapshot().busy || runtime.getSnapshot().editor))) return false;
      working = true;
      try {
        await closeOwner();
        if (ownsCapability) claimed.delete(open);
        ownsCapability = false;
        publish({ status: 'closed', version: null });
        return true;
      } catch (error) { terminal = true; return await failed(error); }
      finally { working = false; }
    },
  });
}
