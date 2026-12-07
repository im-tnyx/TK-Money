import { readCashAccountHistory } from '../../data/accounts/cash-history';
import { createCashRepository } from '../../data/accounts/cash-repository';
import type { createSqliteDatabase } from '../../data/sqlite/database';
import type { CashRepository } from '../../features/accounts/application/cash-repository';
import { createCashRuntime } from '../../features/accounts/groups/cash/cash-runtime';

type Database = ReturnType<typeof createSqliteDatabase>;
type Runtime = ReturnType<typeof createCashRuntime>;
export type AccountsRootSnapshot = Readonly<{ status: 'blocked' | 'idle' | 'initializing' | 'error' | 'closing' | 'closed' | 'close-error'; runtime: null }> |
  Readonly<{ status: 'ready'; runtime: Runtime }>;

/** One owner for the JS app lifetime. No storage work without an explicit factory.
 * Root/route remounts do not replace an unresolved editor or its database manager.
 */
export function createAccountsRoot(createDatabase: (() => Database) | null) {
  let snapshot: AccountsRootSnapshot = Object.freeze({ status: createDatabase ? 'idle' : 'blocked', runtime: null });
  let database: Database | undefined;
  let runtime: Runtime | undefined;
  let initializing: Promise<boolean> | undefined;
  let closing: Promise<boolean> | undefined;
  let historyReads = 0;
  const listeners = new Set<() => void>();
  function publish(next: AccountsRootSnapshot) {
    snapshot = Object.freeze(next);
    for (const listener of [...listeners]) { try { listener(); } catch { /* observers cannot change storage outcomes */ } }
  }
  function makeRuntime(db: Database): Runtime {
    const repository = createCashRepository(db);
    const guarded: CashRepository = Object.freeze({
      async create(command) {
        if (snapshot.status !== 'ready') throw new Error('Accounts unavailable');
        return repository.create(command);
      },
      async manage(command) {
        if (snapshot.status !== 'ready') throw new Error('Accounts unavailable');
        return repository.manage(command);
      },
      async list() {
        if (snapshot.status !== 'ready' && snapshot.status !== 'initializing') throw new Error('Accounts unavailable');
        return repository.list();
      },
    });
    return createCashRuntime(guarded);
  }
  function initialize(): Promise<boolean> {
    if (initializing) return initializing;
    if (snapshot.status === 'ready') return Promise.resolve(true);
    if (!createDatabase || (snapshot.status !== 'idle' && snapshot.status !== 'error')) return Promise.resolve(false);
    const task = Promise.resolve().then(async () => {
      try {
        database ??= createDatabase();
        runtime ??= makeRuntime(database);
        await database.initialize();
        await runtime.list.refresh();
        publish({ status: 'ready', runtime });
        return true;
      } catch {
        publish({ status: 'error', runtime: null });
        return false;
      }
    }).finally(() => { initializing = undefined; });
    initializing = task;
    publish({ status: 'initializing', runtime: null });
    return task;
  }
  async function readCashHistory(accountId: string) {
    if (snapshot.status !== 'ready' || !database) throw new Error('Accounts unavailable');
    historyReads++;
    try { return await readCashAccountHistory(database, accountId); }
    finally { historyReads--; }
  }
  /** Explicit owner-only terminal close. Never run this on route/React effect cleanup. */
  function close(): Promise<boolean> {
    if (closing) return closing;
    if (snapshot.status === 'closed') return Promise.resolve(true);
    if (snapshot.status === 'close-error' || initializing || historyReads || runtime?.getEditor() || runtime?.list.getSnapshot().busy) return Promise.resolve(false);
    const task = Promise.resolve().then(async () => {
      try {
        await database?.close();
        publish({ status: 'closed', runtime: null });
        return true;
      } catch {
        publish({ status: 'close-error', runtime: null });
        return false;
      }
    }).finally(() => { closing = undefined; });
    closing = task;
    publish({ status: 'closing', runtime: null });
    return task;
  }
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    initialize,
    readCashHistory,
    close,
  });
}
