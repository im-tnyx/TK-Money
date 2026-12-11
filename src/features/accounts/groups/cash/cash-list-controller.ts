import { validateAccount, type Account } from '../../../../domain/accounts/account';
import { validateAccountId } from '../../../../domain/accounts/account-validation';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../../../domain/accounts/cash/lifecycle-command';
import type { CashLifecycleResult, CashRepository } from '../../application/cash-repository';
import { buildCashListModel, type CashListModel } from './cash-list-model';

export type CashReadState = Readonly<{ status: 'idle' | 'loading'; model: null }> |
  Readonly<{ status: 'ready' | 'empty' | 'refreshing'; model: CashListModel }> |
  Readonly<{ status: 'error'; model: CashListModel | null }>;
type Management = Readonly<{ status: 'idle' | 'pending' }> |
  Readonly<{ status: 'settled'; outcome: CashLifecycleResult['status'] | 'uncertain'; refresh: 'pending' | 'success' | 'failed' }>;
export type CashListSnapshot = Readonly<{ read: CashReadState; management: Management; revision: number; busy: boolean }>;

function outcomeOf(result: CashLifecycleResult, command: CashLifecycleCommand, before: Account): CashLifecycleResult['status'] {
  switch (result.status) {
    case 'not-found': case 'wrong-type': case 'archived': case 'stale': case 'nonzero-balance': return result.status;
    case 'updated': case 'unchanged': {
      const account = validateAccount(result.account);
      const name = command.kind === 'cash.rename' ? command.name : before.name;
      const status = command.kind === 'cash.archive' ? 'archived' : 'active';
      if (account.id !== before.id || account.type !== 'cash' || account.currency !== before.currency || account.name !== name || account.status !== status ||
        (result.status === 'unchanged' && (command.kind !== 'cash.rename' || name !== before.name))) throw new Error('Invalid lifecycle result');
      return result.status;
    }
    default: throw new Error('Invalid lifecycle outcome');
  }
}

/** One shared instance per repository lifetime; no native composition or screen binding here. */
export function createCashListController(repository: Pick<CashRepository, 'list' | 'manage'>) {
  let snapshot: CashListSnapshot = Object.freeze({ read: Object.freeze({ status: 'idle', model: null }), management: Object.freeze({ status: 'idle' }), revision: 0, busy: false });
  let lastGood: CashListModel | null = null;
  let pending = 0;
  let queue: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  function publish(patch: Partial<CashListSnapshot>): void {
    snapshot = Object.freeze({ ...snapshot, ...patch });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observers cannot change repository outcomes */ } }
  }
  function read(state: CashReadState, revision = snapshot.revision): void {
    publish({ read: Object.freeze(state), revision });
  }
  function management(state: Management): void { publish({ management: Object.freeze(state) }); }
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const task = queue.then(work).finally(() => { pending--; if (pending === 0) publish({ busy: false }); });
    queue = task.then(() => undefined, () => undefined);
    pending++;
    if (!snapshot.busy) publish({ busy: true });
    return task;
  }
  async function load(requiredId?: string): Promise<void> {
    read(lastGood ? { status: 'refreshing', model: lastGood } : { status: 'loading', model: null });
    try {
      const model = buildCashListModel(await repository.list());
      if (requiredId !== undefined && ![...model.active, ...model.archived].some(row => row.account.id === requiredId)) throw new Error('Missing committed Cash account');
      const revision = snapshot.revision + 1;
      if (!Number.isSafeInteger(revision)) throw new Error('Cash list revision exhausted');
      lastGood = model;
      read({ status: model.active.length || model.archived.length ? 'ready' : 'empty', model }, revision);
    } catch {
      read({ status: 'error', model: lastGood });
      throw new Error('Cash list refresh failed');
    }
  }
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
    refresh: () => enqueue(() => load()),
    /** Each committed Save refresh gets a new read, never a pre-commit in-flight result. */
    async refreshAfterSave(accountId: string): Promise<void> {
      const id = validateAccountId(accountId);
      await enqueue(() => load(id));
    },
    /** False means ignored; a handled command exposes its outcome separately from refresh. */
    async manage(input: CashLifecycleCommand, displayedRevision: number): Promise<boolean> {
      if (pending || snapshot.read.status !== 'ready' || snapshot.revision !== displayedRevision) return false;
      const command = prepareCashLifecycle(input);
      const before = snapshot.read.model.active.find(row => row.account.id === command.accountId)?.account;
      if (!before || before.name !== command.expectedName) return false;
      return enqueue(async () => {
        management({ status: 'pending' });
        let outcome: CashLifecycleResult['status'] | 'uncertain';
        try { outcome = outcomeOf(await repository.manage(command), command, before); }
        catch { outcome = 'uncertain'; }
        management({ status: 'settled', outcome, refresh: 'pending' });
        let refresh: 'success' | 'failed';
        try { await load(); refresh = 'success'; } catch { refresh = 'failed'; }
        management({ status: 'settled', outcome, refresh });
        return true;
      });
    },
  });
}
