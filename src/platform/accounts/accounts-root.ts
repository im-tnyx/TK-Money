import { readCashAccountHistory } from '../../data/accounts/cash-history';
import { createCashJournal, type CashJournalState } from '../../data/accounts/cash-journal';
import { createCashRepository } from '../../data/accounts/cash-repository';
import type { createSqliteDatabase } from '../../data/sqlite/database';
import type { CashRepository } from '../../features/accounts/application/cash-repository';
import { createCashRuntime } from '../../features/accounts/groups/cash/cash-runtime';

type Database = ReturnType<typeof createSqliteDatabase>;
type Runtime = ReturnType<typeof createCashRuntime>;
export type CashRecovery = Exclude<CashJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
export type CashRecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';
export type AccountsRootSnapshot = Readonly<{ status: 'blocked' | 'idle' | 'initializing' | 'error' | 'closing' | 'closed' | 'close-error'; runtime: null }> |
  Readonly<{ status: 'recovering'; runtime: null; recovery: CashRecovery }> |
  Readonly<{ status: 'ready'; runtime: Runtime; recovery?: CashRecovery }>;
const unknownRecovery = (): CashRecovery => Object.freeze({ status: 'unknown' });

/** One owner per JS lifetime. Journal mode is an explicit synthetic-only candidate.
 * The legacy v1 fixture contract is unchanged; no production activation is implied.
 */
export function createAccountsRoot(createDatabase: (() => Database) | null, mode: 'legacy' | 'journal' = 'legacy') {
  let snapshot: AccountsRootSnapshot = Object.freeze({ status: createDatabase ? 'idle' : 'blocked', runtime: null });
  let database: Database | undefined;
  let runtime: Runtime | undefined;
  let journal: ReturnType<typeof createCashJournal> | undefined;
  let initializing: Promise<boolean> | undefined;
  let recoveryWork: Promise<boolean> | undefined;
  let closing: Promise<boolean> | undefined;
  let historyReads = 0;
  const listeners = new Set<() => void>();
  const recoveryListeners = new Set<() => void>();
  let lastRecoveryBlocked = true;
  let stopRecoveryRuntime: (() => void) | undefined;

  // UI and action admission share one predicate, including work not represented in the root snapshot.
  function getRecoveryBlocked(): boolean {
    if (mode !== 'journal' || !journal || !database || !runtime ||
        !((snapshot.status === 'ready' || snapshot.status === 'recovering') && snapshot.recovery)) return true;
    const editor = runtime.getEditor();
    return !!(recoveryWork || initializing || closing || historyReads || runtime.list.getSnapshot().busy || editor?.attached || editor?.running);
  }
  function notifyRecovery(): void {
    const blocked = getRecoveryBlocked();
    if (blocked === lastRecoveryBlocked) return;
    lastRecoveryBlocked = blocked;
    for (const listener of [...recoveryListeners]) { try { listener(); } catch { /* observers cannot change recovery outcomes */ } }
  }
  function publish(next: AccountsRootSnapshot) {
    snapshot = Object.freeze(next);
    for (const listener of [...listeners]) { try { listener(); } catch { /* observers cannot change storage outcomes */ } }
    notifyRecovery();
  }
  function makeRuntime(db: Database): Runtime {
    const repository = createCashRepository(db);
    const current = () => runtime === created;
    const canManageAccounts = () => current() && snapshot.status === 'ready' &&
      (mode === 'legacy' || (!!journal && !snapshot.recovery));
    const guarded: CashRepository = Object.freeze({
      async create(command) {
        if (!current() || snapshot.status !== 'ready') throw new Error('Accounts unavailable');
        if (mode === 'legacy') return repository.create(command);
        if (!journal) throw new Error('Cash journal unavailable');
        const activeJournal = journal;
        // Retained editor retries use the same immutable command. No second editor can enter.
        try {
          publish({ status: 'ready', runtime: created, recovery: unknownRecovery() });
          const staged = await activeJournal.stage(command);
          if (staged.status === 'empty') throw new Error('Missing staged command');
          publish({ status: 'ready', runtime: created, recovery: staged });
          const committed = await activeJournal.commit(command);
          if (committed.status !== 'committed') throw new Error('Missing committed command');
          publish({ status: 'ready', runtime: created, recovery: committed });
          return { status: staged.status === 'committed' ? 'replayed' : 'created', accountId: committed.accountId };
        } catch {
          publish({ status: 'ready', runtime: created, recovery: unknownRecovery() });
          throw new Error('Cash save requires reconciliation');
        }
      },
      async manage(command) {
        if (!canManageAccounts()) throw new Error('Accounts unavailable');
        if (mode === 'legacy') return repository.manage(command);
        const activeJournal = journal;
        if (!activeJournal) throw new Error('Cash journal unavailable');
        try { return await activeJournal.manage(command); }
        catch {
          // A hidden pending slot, failed write or lost response must not
          // permit a new command. Explicit inspection reconciles the root.
          publish({ status: 'ready', runtime: created, recovery: unknownRecovery() });
          throw new Error('Cash management requires reconciliation');
        }
      },
      async list() {
        if (!current() || (snapshot.status !== 'ready' && snapshot.status !== 'initializing')) throw new Error('Accounts unavailable');
        return repository.list();
      },
    });
    const created: Runtime = createCashRuntime(guarded, retained => mode === 'legacy' ||
      (current() && snapshot.status === 'ready' && (!snapshot.recovery || retained)), canManageAccounts);
    return created;
  }
  function replaceRuntime(db: Database): Runtime {
    stopRecoveryRuntime?.();
    const created = makeRuntime(db);
    runtime = created;
    if (mode === 'journal') {
      const stopEditor = created.subscribeEditor(notifyRecovery);
      const stopList = created.list.subscribe(notifyRecovery);
      stopRecoveryRuntime = () => { stopEditor(); stopList(); };
    }
    notifyRecovery();
    return created;
  }
  async function finishInspection(state: CashJournalState, activeRuntime: Runtime): Promise<boolean> {
    if (state.status !== 'empty') {
      publish({ status: 'recovering', runtime: null, recovery: state });
      return true;
    }
    await activeRuntime.list.refresh();
    publish({ status: 'ready', runtime: activeRuntime });
    return true;
  }
  function initialize(): Promise<boolean> {
    if (initializing) return initializing;
    if (snapshot.status === 'ready' || snapshot.status === 'recovering') return Promise.resolve(true);
    if (!createDatabase || (snapshot.status !== 'idle' && snapshot.status !== 'error')) return Promise.resolve(false);
    const task = Promise.resolve().then(async () => {
      try {
        database ??= createDatabase();
        runtime ??= replaceRuntime(database);
        await database.initialize();
        if (mode === 'journal') {
          journal ??= createCashJournal(database);
          try { return await finishInspection(await journal.inspect(), runtime); }
          catch { publish({ status: 'recovering', runtime: null, recovery: unknownRecovery() }); return false; }
        }
        await runtime.list.refresh();
        publish({ status: 'ready', runtime });
        return true;
      } catch {
        publish({ status: 'error', runtime: null });
        return false;
      }
    }).finally(() => { initializing = undefined; notifyRecovery(); });
    initializing = task;
    publish({ status: 'initializing', runtime: null });
    return task;
  }
  /** Explicit recovery only. An active editor must settle and release/detach first.
   * The displayed recovery object is a capability for this exact observation, not a new command.
   */
  function recoverCash(action: CashRecoveryAction, expected: CashRecovery): Promise<boolean> {
    const observed = snapshot.status === 'ready' || snapshot.status === 'recovering' ? snapshot.recovery : undefined;
    const editor = runtime?.getEditor();
    if (mode !== 'journal' || !journal || !database || !runtime || !observed || observed !== expected ||
        getRecoveryBlocked()) return Promise.resolve(false);
    if (action !== 'inspect' && (expected.status === 'unknown' ||
        (action === 'acknowledge' ? expected.status !== 'committed' : expected.status !== 'prepared'))) return Promise.resolve(false);
    const activeJournal = journal;
    const db = database;
    const task = Promise.resolve().then(async () => {
      try {
        const actual = await activeJournal.inspect();
        // Only after an authoritative read may a detached in-memory editor be retired.
        if (editor) replaceRuntime(db);
        const activeRuntime = runtime!;
        if (action === 'inspect') return await finishInspection(actual, activeRuntime);
        if (actual.status === 'empty' || expected.status === 'unknown' || actual.status !== expected.status ||
            actual.command.operationKey !== expected.command.operationKey) {
          await finishInspection(actual, activeRuntime);
          return false;
        }
        if (action === 'resume') return await finishInspection(await activeJournal.commit(expected.command), activeRuntime);
        if (action === 'cancel') await activeJournal.cancel(expected.command);
        else if (action === 'acknowledge' && actual.status === 'committed') {
          await activeRuntime.list.refresh();
          const read = activeRuntime.list.getSnapshot().read;
          if (read.status !== 'ready' || !read.model.active.some(row => row.account.id === actual.accountId)) throw new Error('Committed account unavailable');
          await activeJournal.acknowledge(expected.command);
        } else throw new Error('Invalid recovery action');
        return await finishInspection(await activeJournal.inspect(), activeRuntime);
      } catch {
        publish({ status: 'recovering', runtime: null, recovery: unknownRecovery() });
        return false;
      }
    }).finally(() => { recoveryWork = undefined; notifyRecovery(); });
    recoveryWork = task;
    publish({ status: 'initializing', runtime: null });
    return task;
  }
  async function readCashHistory(accountId: string) {
    if (snapshot.status !== 'ready' || !database) throw new Error('Accounts unavailable');
    historyReads++;
    notifyRecovery();
    try { return await readCashAccountHistory(database, accountId); }
    finally { historyReads--; notifyRecovery(); }
  }
  /** Explicit owner-only terminal close. Never run this on route/React effect cleanup. */
  function close(): Promise<boolean> {
    if (closing) return closing;
    if (snapshot.status === 'closed') return Promise.resolve(true);
    if (snapshot.status === 'close-error' || initializing || recoveryWork || historyReads || runtime?.getEditor() || runtime?.list.getSnapshot().busy) return Promise.resolve(false);
    const task = Promise.resolve().then(async () => {
      try {
        await database?.close();
        publish({ status: 'closed', runtime: null });
        return true;
      } catch {
        publish({ status: 'close-error', runtime: null });
        return false;
      }
    }).finally(() => { closing = undefined; stopRecoveryRuntime?.(); stopRecoveryRuntime = undefined; notifyRecovery(); });
    closing = task;
    publish({ status: 'closing', runtime: null });
    return task;
  }
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getRecoveryBlocked,
    subscribeRecovery(listener: () => void): () => void { recoveryListeners.add(listener); return () => { recoveryListeners.delete(listener); }; },
    initialize,
    recoverCash,
    readCashHistory,
    close,
  });
}
