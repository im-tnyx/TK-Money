import { buildCashListModel, type CashListModel } from '../groups/cash/cash-list-model';
import type { CashListSnapshot } from '../groups/cash/cash-list-controller';
import type { createSharedAccountRuntime, SharedRuntimeSnapshot } from './shared-account-runtime';

type CashManagementReadView = Pick<SharedRuntimeSnapshot, 'status' | 'rows' | 'revision' | 'busy' | 'editor' | 'management'> &
  Readonly<{ recovery: unknown; bankRecovery?: unknown }>;
type CashManagementRuntime = Pick<ReturnType<typeof createSharedAccountRuntime>, 'subscribe' | 'refresh' | 'manageCash'> &
  Readonly<{ getSnapshot(): CashManagementReadView }>;

/** Read projection of the same versioned owner, not another editor or repository.
 * Existing Cash management sheets retain revision/row identity checks. */
export function createSharedCashManagementView(runtime: CashManagementRuntime) {
  let previous: CashManagementReadView | null = null;
  let previousRows: SharedRuntimeSnapshot['rows'] = null;
  let model: CashListModel | null = null;
  let cached: CashListSnapshot;
  function getSnapshot(): CashListSnapshot {
    const now = runtime.getSnapshot();
    if (now === previous) return cached;
    if (now.rows !== previousRows) {
      const next = now.rows ? buildCashListModel(now.rows.filter(row => row.account.type === 'cash')
        .map(({ account, balance }) => ({ account, balance }))) : null;
      // Failed validation must never cache a new row identity with an old model.
      model = next;
      previousRows = now.rows;
    }
    const read: CashListSnapshot['read'] = now.status === 'ready' && model
      ? { status: model.active.length || model.archived.length ? 'ready' : 'empty', model }
      : now.status === 'initializing'
        ? model ? { status: 'refreshing', model } : { status: 'loading', model: null }
        : { status: 'error', model };
    cached = Object.freeze({ read: Object.freeze(read), management: now.management, revision: now.revision, busy: now.busy });
    previous = now;
    return cached;
  }
  return Object.freeze({
    list: Object.freeze({ getSnapshot, subscribe: runtime.subscribe, async refresh() { await runtime.refresh(); } }),
    getEditor: () => runtime.getSnapshot().editor,
    subscribeEditor: runtime.subscribe,
    canManage: () => {
      const now = runtime.getSnapshot();
      return now.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery && !now.editor;
    },
    manage: runtime.manageCash,
  });
}
