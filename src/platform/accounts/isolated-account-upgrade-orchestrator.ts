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

type StoredVersion = Exclude<AccountUpgradeSourceVersion, 0> | 10;
type Version = AccountUpgradeSourceVersion | 10;
type CreateState = Exclude<CreateJournalState<SharedV10CreateCommand>, { status: 'empty' }>;
type BankState = Exclude<BankLifecycleJournalState, { status: 'empty' }>;
type Pending = Readonly<{ lane: 'create'; state: CreateState }> | Readonly<{ lane: 'bank-lifecycle'; state: BankState }>;
type RecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';
export type UpgradeSnapshot =
  Readonly<{ status: 'idle' | 'probing' | 'closed'; version: null }> |
  Readonly<{ status: 'validating'; version: StoredVersion }> |
  Readonly<{ status: 'migrating'; version: AccountUpgradeSourceVersion; target: number }> |
  Readonly<{ status: 'recovery'; version: StoredVersion; pending: Pending; busy: boolean }> |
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
  createRuntime?: (clock: () => Date) => Runtime;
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
function exactOwner(version: StoredVersion, open: Open): RecoveryOwner {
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

function createUpgradeOwner(open: Open, clock?: () => Date, developmentOnly = false, withCurrency?: VerifiedCurrencyAdmission) {
  let snapshot: IntegratedV10Snapshot = Object.freeze({ status: 'idle', version: null });
  let working = false, terminal = false, ownsCapability = false, connected = false;
  let owner: RecoveryOwner | undefined;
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
          actual === 6 || actual === 7 || actual === 8 || actual === 9 || actual === 10);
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
  async function installRuntime(current: RecoveryOwner, runtimeClock: () => Date): Promise<boolean> {
    requireUpgrade(current.createRuntime && !runtime);
    const next = current.createRuntime(runtimeClock);
    runtime = next;
    requireUpgrade(await next.initialize());
    requireUpgrade(!terminal && !next.getSnapshot().busy);
    const live = () => !terminal && runtime === next && snapshot.status === 'runtime';
    const port = Object.freeze<IntegratedV10Runtime>({
      version: next.version, getSnapshot: next.getSnapshot, subscribe: next.subscribe,
      getOverview: preferences => live() ? next.getOverview(preferences) : null,
      async readHistory(id, revision) {
        if (!live()) return null;
        reads++;
        try {
          const history = await next.readHistory(id, revision);
          return live() ? history : null;
        } finally {
          reads--;
          if (terminal) sync(); // A read can hit a terminal storage rollback without a runtime publication.
        }
      },
      refresh: () => live() ? next.refresh() : Promise.resolve(false),
      attachEditor: context => live() ? next.attachEditor(context) : null,
      recover: (action, expected) => live() ? next.recover(action, expected) : Promise.resolve(false),
      recoverBank: (action, expected) => live() ? next.recoverBank(action, expected) : Promise.resolve(false),
      manageCash: (command, revision) => live() ? next.manageCash(command, revision) : Promise.resolve(false),
      manageBankMetadata: (intent, revision) => live() ? next.manageBankMetadata(intent, revision) : Promise.resolve(false),
      manageBankPaymentMode: (intent, revision) => live() ? next.manageBankPaymentMode(intent, revision) : Promise.resolve(false),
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
    if (developmentOnly) requireUpgrade(version === 0 || version === 10);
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
    for (;;) {
      if (version !== 0) {
        publish({ status: 'validating', version });
        const current = exactOwner(version, permit());
        owner = current;
        await current.initialize();
        if (version === 10 && clock) return installRuntime(current, clock);
        if (await observe(version, current)) return true;
        await closeOwner();
      }
      // A successful V10 observation always returns above.
      requireUpgrade(version !== 10);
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
  return Object.freeze({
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
      if (working || terminal || !ownsCapability || snapshot !== expected || snapshot.status !== 'inspection-required') return Promise.resolve(false);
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
      if (working || terminal || reads || snapshot.status === 'closed' ||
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
