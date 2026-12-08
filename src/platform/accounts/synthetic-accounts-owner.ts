import { createCashJournal, type CashJournalState } from '../../data/accounts/cash-journal';
import { createCashRepository } from '../../data/accounts/cash-repository';
import { createSharedAccountJournal } from '../../data/accounts/shared-account-journal';
import { readSharedAccountHistory } from '../../data/accounts/shared-account-history';
import { createGuardedLegacyRecoveryDatabase, createGuardedSharedAccountDatabase } from '../../data/sqlite/account-upgrade';
import { SqliteFoundationError, type SqliteDriver } from '../../data/sqlite/database';
import { createSharedAccountRuntime, type SharedRuntimeSnapshot } from '../../features/accounts/application/shared-account-runtime';
import { createSharedCashManagementView } from '../../features/accounts/application/shared-cash-management-view';
import { parseMoney } from '../../domain/money/parser';

type Runtime = ReturnType<typeof createSharedAccountRuntime>;
type Management = ReturnType<typeof createSharedCashManagementView>;
type Database = ReturnType<typeof createGuardedSharedAccountDatabase>;
type LegacyRecovery = Exclude<CashJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
export type SyntheticAccountsSnapshot =
  Readonly<{ status: 'idle' | 'initializing' | 'closed'; runtime: null }> |
  Readonly<{ status: 'error'; runtime: null; retryable: boolean }> |
  Readonly<{ status: 'legacy-recovery'; runtime: null; recovery: LegacyRecovery; busy: boolean }> |
  Readonly<{ status: 'shared'; runtime: Runtime; value: SharedRuntimeSnapshot; management: Management }>;
type RecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';

/** One exclusive synthetic owner for the reserved file, never two live managers.
 * V3 preflight defers a valid pending V2 slot. V2 is then recovery-only until
 * explicit resolution, closed before a new guarded V3 initialization. */
export function createSyntheticAccountsOwner(open: () => Promise<SqliteDriver>, clock: () => Date = () => new Date()) {
  let snapshot: SyntheticAccountsSnapshot = Object.freeze({ status: 'idle', runtime: null });
  const listeners = new Set<() => void>();
  let v3: Database | undefined;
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
  async function enterV3(): Promise<boolean> {
    if (legacy) {
      await legacy.close();
      legacy = undefined;
      journal = undefined;
    }
    publish({ status: 'initializing', runtime: null });
    v3 ??= createGuardedSharedAccountDatabase(open);
    try { await v3.initialize(); }
    catch (error) {
      // Only a verified live V2 slot permits a recovery handoff. Failed or
      // ambiguous rollback/close never opens a different manager.
      if (!(error instanceof SqliteFoundationError) || error.code !== 'migration-pending') throw error;
      await v3.close();
      legacy = createGuardedLegacyRecoveryDatabase(open);
      await legacy.initialize();
      journal = createCashJournal(legacy);
      const state = await journal.inspect();
      if (state.status === 'empty') throw new Error('Legacy recovery changed');
      legacyState(state);
      return true;
    }
    const next = createSharedAccountRuntime(createSharedAccountJournal(v3), clock);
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
    try { return await enterV3(); }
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
      if (actual.status === 'empty') { await enterV3(); return action === 'inspect'; }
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
      if (next.status === 'empty') return await enterV3();
      legacyState(next); return true;
    } catch (error) {
      if (!legacy || !journal || (error instanceof SqliteFoundationError && (error.code === 'unusable' || error.code === 'rollback'))) failed(error);
      else legacyState(Object.freeze({ status: 'unknown' }));
      return false;
    } finally { working = false; }
  }
  async function readHistory(accountId: string) {
    const current = runtime;
    if (!current || !v3 || snapshot.status !== 'shared' || current.getSnapshot().status !== 'ready' ||
        current.getSnapshot().recovery) throw new Error('Accounts unavailable');
    reads++;
    try {
      const result = await readSharedAccountHistory(v3, accountId);
      if (runtime !== current || current.getSnapshot().status !== 'ready' || current.getSnapshot().recovery) throw new Error('Accounts changed');
      return result;
    } finally { reads--; }
  }
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize, recoverLegacy, readHistory,
    async close(): Promise<boolean> {
      if (working || reads || terminal || (runtime && !runtime.close())) return false;
      working = true;
      try {
        unsubscribe?.(); unsubscribe = undefined;
        await legacy?.close(); await v3?.close();
        terminal = true;
        publish({ status: 'closed', runtime: null }); return true;
      } catch (error) { terminal = true; failed(error); return false; }
      finally { working = false; }
    },
  });
}
