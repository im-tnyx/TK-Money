import { createCashJournal, type CashJournalState } from '../../data/accounts/cash-journal';
import { createCashRepository } from '../../data/accounts/cash-repository';
import { createSharedAccountJournal, createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../data/accounts/bank-lifecycle-journal';
import { readSharedAccountHistory, readSharedV5AccountHistory } from '../../data/accounts/shared-account-history';
import { createGuardedLegacyRecoveryDatabase, createGuardedSharedAccountDatabase, createGuardedSyntheticV5AccountDatabase,
  createGuardedPriorSharedRecoveryDatabase, SharedV5MigrationPendingError } from '../../data/sqlite/account-upgrade';
import { SqliteFoundationError, type SqliteDriver } from '../../data/sqlite/database';
import { createReservedSyntheticConnectionOpener, getOrCreateSyntheticComposition } from '../../data/sqlite/native-database';
import { createSharedAccountRuntime, verifyResult, type SharedRuntimeSnapshot } from '../../features/accounts/application/shared-account-runtime';
import type { SharedAccountRepository, SharedJournalState } from '../../features/accounts/application/shared-account-repository';
import { createSharedCashManagementView } from '../../features/accounts/application/shared-cash-management-view';
import { parseMoney } from '../../domain/money/parser';

type Runtime = ReturnType<typeof createSharedAccountRuntime>;
type Management = ReturnType<typeof createSharedCashManagementView>;
type Database = ReturnType<typeof createGuardedSharedAccountDatabase>;
type LegacyRecovery = Exclude<CashJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
type PriorRecovery = Exclude<SharedJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
export type SyntheticAccountsSnapshot =
  Readonly<{ status: 'idle' | 'initializing' | 'closed'; runtime: null }> |
  Readonly<{ status: 'error'; runtime: null; retryable: boolean }> |
  Readonly<{ status: 'legacy-recovery'; runtime: null; recovery: LegacyRecovery; busy: boolean }> |
  Readonly<{ status: 'prior-create-recovery'; runtime: null; version: 3 | 4; recovery: PriorRecovery; busy: boolean }> |
  Readonly<{ status: 'shared'; runtime: Runtime; value: SharedRuntimeSnapshot; management: Management }>;
type RecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';

/** Live development entrypoint stays on V3 until owner device acceptance. */
export function createSyntheticAccountsOwner(open: () => Promise<SqliteDriver>, clock: () => Date = () => new Date()) {
  return createVersionedSyntheticAccountsOwner(open, clock, 3);
}

/** Live native V3 composition. The actual owner object and its private opener
 * are retained by the runtime registry through Fast Refresh/remount. */
export function getNativeSyntheticAccountsOwner() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return getOrCreateSyntheticComposition('v3', () => {
    let open!: () => Promise<SqliteDriver>;
    const owner = createSyntheticAccountsOwner(() => open());
    open = createReservedSyntheticConnectionOpener(owner, 'v3');
    return owner;
  });
}

/** Isolated V5 composition candidate. No provider/native opener binds this
 * entrypoint. One owner implementation, never simultaneous managers. */
export function createIsolatedV5SyntheticAccountsOwner(open: () => Promise<SqliteDriver>, clock: () => Date = () => new Date()) {
  return createVersionedSyntheticAccountsOwner(open, clock, 5);
}

function createVersionedSyntheticAccountsOwner(open: () => Promise<SqliteDriver>, clock: () => Date, target: 3 | 5) {
  let snapshot: SyntheticAccountsSnapshot = Object.freeze({ status: 'idle', runtime: null });
  const listeners = new Set<() => void>();
  let sharedDb: Database | undefined;
  let priorDb: Database | undefined;
  let priorJournal: SharedAccountRepository | undefined;
  let legacy: Database | undefined;
  let journal: ReturnType<typeof createCashJournal> | undefined;
  let runtime: Runtime | undefined;
  let unsubscribe: (() => void) | undefined;
  let working = false;
  let terminal = false;
  let reads = 0;
  function publish(next: SyntheticAccountsSnapshot): void {
    snapshot = Object.freeze(next);
    for (const listener of [...listeners]) { try { listener(); } catch { /* observer isolation */ } }
  }
  function failed(error: unknown): void {
    if (error instanceof SqliteFoundationError && (error.code === 'unusable' || error.code === 'rollback')) terminal = true;
    publish({ status: 'error', runtime: null, retryable: !terminal });
  }
  function legacyState(recovery: LegacyRecovery, busy = false): void {
    publish({ status: 'legacy-recovery', runtime: null, recovery, busy });
  }
  function priorState(version: 3 | 4, recovery: PriorRecovery, busy = false): void {
    publish({ status: 'prior-create-recovery', runtime: null, version, recovery, busy });
  }
  async function enterShared(): Promise<boolean> {
    // A failed close aborts the handoff. Never reopen another manager until
    // the previous one has closed successfully.
    if (legacy) {
      await legacy.close();
      legacy = undefined;
      journal = undefined;
    }
    if (priorDb) {
      await priorDb.close();
      priorDb = undefined;
      priorJournal = undefined;
    }
    publish({ status: 'initializing', runtime: null });
    sharedDb ??= target === 5 ? createGuardedSyntheticV5AccountDatabase(open) : createGuardedSharedAccountDatabase(open);
    try { await sharedDb.initialize(); }
    catch (error) {
      const version = target === 5
        ? error instanceof SharedV5MigrationPendingError ? error.version : null
        : error instanceof SqliteFoundationError && error.code === 'migration-pending' ? 2 : null;
      // Only a verified occupied old slot permits a version-specific handoff.
      if (version === null) throw error;
      await sharedDb.close();
      sharedDb = undefined;
      if (version === 2) {
        legacy = createGuardedLegacyRecoveryDatabase(open);
        await legacy.initialize();
        journal = createCashJournal(legacy);
        const state = await journal.inspect();
        if (state.status === 'empty') throw new Error('Legacy recovery changed');
        legacyState(state);
      } else {
        priorDb = createGuardedPriorSharedRecoveryDatabase(open, version);
        await priorDb.initialize();
        priorJournal = version === 4 ? createSharedV4AccountJournal(priorDb) : createSharedAccountJournal(priorDb);
        const state = await priorJournal.inspect();
        if (state.status === 'empty') throw new Error('Prior recovery changed');
        priorState(version, state);
      }
      return true;
    }
    const next = target === 5
      ? createSharedAccountRuntime(createSharedV5AccountJournal(sharedDb), clock, createBankLifecycleJournal(sharedDb))
      : createSharedAccountRuntime(createSharedAccountJournal(sharedDb), clock);
    runtime = next;
    const management = createSharedCashManagementView(next);
    const initialized = await next.initialize();
    const update = () => publish({ status: 'shared', runtime: next, value: next.getSnapshot(), management });
    unsubscribe = next.subscribe(update);
    update();
    return initialized;
  }
  async function initialize(): Promise<boolean> {
    if (working || terminal || runtime || (snapshot.status !== 'idle' && snapshot.status !== 'error')) return false;
    working = true;
    try { return await enterShared(); }
    catch (error) { failed(error); return false; }
    finally { working = false; }
  }
  async function recoverLegacy(action: RecoveryAction, expected: LegacyRecovery): Promise<boolean> {
    if (working || terminal || snapshot.status !== 'legacy-recovery' || snapshot.recovery !== expected || !legacy || !journal) return false;
    if (action !== 'inspect' && (expected.status === 'unknown' ||
      (action === 'acknowledge' ? expected.status !== 'committed' : expected.status !== 'prepared'))) return false;
    working = true;
    legacyState(expected, true);
    try {
      const actual = await journal.inspect();
      if (actual.status === 'empty') { await enterShared(); return action === 'inspect'; }
      if (action === 'inspect') { legacyState(actual); return true; }
      if (expected.status === 'unknown' || expected.status !== actual.status ||
          JSON.stringify(expected.command) !== JSON.stringify(actual.command) ||
          (actual.status === 'committed' && expected.status === 'committed' && actual.accountId !== expected.accountId)) {
        legacyState(actual); return false;
      }
      if (action === 'resume') {
        const result = await journal.commit(actual.command);
        if (result.status !== 'committed' || result.accountId !== actual.command.accountId) throw new Error('Legacy commit unavailable');
      } else if (action === 'cancel') await journal.cancel(actual.command);
      else if (actual.status === 'committed') {
        const rows = await createCashRepository(legacy).list();
        const row = rows.find(item => item.account.id === actual.accountId);
        const amount = parseMoney(actual.command.currency, actual.command.openingAmount);
        if (!row || row.account.status !== 'active' || row.account.name !== actual.command.name ||
          row.balance.currency !== amount.currency || row.balance.minorUnits !== amount.minorUnits) throw new Error('Legacy saved account unavailable');
        await journal.acknowledge(actual.command);
      } else return false;
      const next = await journal.inspect();
      if (next.status === 'empty') return await enterShared();
      legacyState(next); return true;
    } catch (error) {
      if (!legacy || !journal || (error instanceof SqliteFoundationError && (error.code === 'unusable' || error.code === 'rollback'))) failed(error);
      else legacyState(Object.freeze({ status: 'unknown' }));
      return false;
    } finally { working = false; }
  }
  async function recoverPriorCreate(action: RecoveryAction, expected: PriorRecovery): Promise<boolean> {
    if (target !== 5 || working || terminal || snapshot.status !== 'prior-create-recovery' ||
        snapshot.recovery !== expected || !priorDb || !priorJournal) return false;
    if (action !== 'inspect' && (expected.status === 'unknown' ||
      (action === 'acknowledge' ? expected.status !== 'committed' : expected.status !== 'prepared'))) return false;
    const version = snapshot.version;
    working = true;
    priorState(version, expected, true);
    try {
      const actual = await priorJournal.inspect();
      if (actual.status === 'empty') { await enterShared(); return action === 'inspect'; }
      if (action === 'inspect') { priorState(version, actual); return true; }
      if (expected.status === 'unknown' || JSON.stringify(expected) !== JSON.stringify(actual)) {
        priorState(version, actual); return false;
      }
      if (action === 'resume') {
        const result = await priorJournal.commit(actual.command);
        if (result.status !== 'committed' || result.accountId !== actual.command.accountId ||
            JSON.stringify(result.command) !== JSON.stringify(actual.command)) throw new Error('Prior commit unavailable');
      } else if (action === 'cancel') await priorJournal.cancel(actual.command);
      else if (actual.status === 'committed') {
        verifyResult(await priorJournal.list(), actual.command, actual.accountId);
        await priorJournal.acknowledge(actual.command);
      } else return false;
      const next = await priorJournal.inspect();
      if (next.status === 'empty') return await enterShared();
      priorState(version, next); return true;
    } catch (error) {
      if (!priorDb || !priorJournal || (error instanceof SqliteFoundationError && (error.code === 'unusable' || error.code === 'rollback'))) failed(error);
      else priorState(version, Object.freeze({ status: 'unknown' }));
      return false;
    } finally { working = false; }
  }
  async function readHistory(accountId: string) {
    const current = runtime;
    if (!current || !sharedDb || snapshot.status !== 'shared' || current.getSnapshot().status !== 'ready' ||
        current.getSnapshot().recovery || current.getSnapshot().bankRecovery ||
        (target === 5 && current.getSnapshot().busy)) throw new Error('Accounts unavailable');
    const revision = current.getSnapshot().revision;
    reads++;
    try {
      const result = target === 5 ? await readSharedV5AccountHistory(sharedDb, accountId) : await readSharedAccountHistory(sharedDb, accountId);
      if (runtime !== current || current.getSnapshot().status !== 'ready' || current.getSnapshot().recovery || current.getSnapshot().bankRecovery ||
          (target === 5 && (current.getSnapshot().busy || current.getSnapshot().revision !== revision))) throw new Error('Accounts changed');
      return result;
    } finally { reads--; }
  }
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize, recoverLegacy, recoverPriorCreate, readHistory,
    async close(): Promise<boolean> {
      if (working || reads || terminal || (runtime && !runtime.close())) return false;
      working = true;
      try {
        unsubscribe?.(); unsubscribe = undefined;
        await legacy?.close(); await priorDb?.close(); await sharedDb?.close();
        terminal = true;
        publish({ status: 'closed', runtime: null }); return true;
      } catch (error) { terminal = true; failed(error); return false; }
      finally { working = false; }
    },
  });
}
