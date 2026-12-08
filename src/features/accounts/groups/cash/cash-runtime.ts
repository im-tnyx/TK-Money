import { validateAccountId } from '../../../../domain/accounts/account-validation';
import type { CashLifecycleCommand } from '../../../../domain/accounts/cash/lifecycle-command';
import type { CashRepository } from '../../application/cash-repository';
import type { CashFormContext } from './cash-form';
import { createCashListController } from './cash-list-controller';
import { createCashSaveController, type CashSaveDependencies, type CashSaveState } from './cash-save-controller';

type EditorInputs = Pick<CashSaveDependencies, 'readContext' | 'prepareIdentity'>;
type EditorSnapshot = Readonly<{ id: string; attached: boolean; running: boolean; state: CashSaveState }>;
type EditorSlot = {
  id: string;
  binding: EditorInputs | null;
  controller: ReturnType<typeof createCashSaveController>;
  running: boolean;
};
const unavailable: CashFormContext = Object.freeze({ group: null, draft: null, formRevision: 0, moneyRevision: 0,
  allowedCurrencies: Object.freeze([]), interactionReady: false });
function noWrite(state: CashSaveState): boolean {
  return state.status === 'idle' || state.status === 'invalid' || state.status === 'preparation-failed';
}

/** Injected composition candidate. Own exactly one instance for the repository lifetime.
 * Editor IDs must be stable across route remounts, not reused for unrelated drafts.
 * This protects in-memory attempts only; never activate without durable recovery policy.
 */
export function createCashRuntime(repository: CashRepository, canAttachEditor: (retained: boolean) => boolean = () => true,
  canManageAccounts: () => boolean = () => true) {
  const list = createCashListController(repository);
  let slot: EditorSlot | null = null;
  let editorSnapshot: EditorSnapshot | null = null;
  let stopEditorState: (() => void) | undefined;
  const editorListeners = new Set<() => void>();

  function publishEditor(): void {
    const next = slot ? { id: slot.id, attached: slot.binding !== null,
      running: slot.running, state: slot.controller.getSnapshot() } : null;
    const previous = editorSnapshot;
    if (next === null ? previous === null : previous !== null && previous.id === next.id &&
        previous.attached === next.attached && previous.running === next.running && previous.state === next.state) return;
    editorSnapshot = next === null ? null : Object.freeze(next);
    for (const listener of [...editorListeners]) { try { listener(); } catch { /* observers cannot change editor outcomes */ } }
  }
  function retire(record: EditorSlot): void {
    if (slot !== record) return;
    slot = null;
    stopEditorState?.();
    stopEditorState = undefined;
  }
  function discardUnused(record: EditorSlot): void {
    if (slot === record && !record.binding && !record.running && noWrite(record.controller.getSnapshot())) retire(record);
  }
  function attachEditor(editorId: string, inputs: EditorInputs) {
    const id = validateAccountId(editorId);
    if (!canAttachEditor(slot !== null)) return null;
    if (slot && (slot.id !== id || slot.binding || slot.running)) return null;
    if (!slot) {
      if (list.getSnapshot().busy) return null;
      const record: EditorSlot = {
        id, binding: null, running: false,
        controller: createCashSaveController({
          readContext: () => record.binding?.readContext() ?? unavailable,
          prepareIdentity: value => {
            if (!record.binding) throw new Error('Cash editor unavailable');
            return record.binding.prepareIdentity(value);
          },
          repository, refreshAccounts: list.refreshAfterSave,
        }),
      };
      slot = record;
      stopEditorState = record.controller.subscribe(publishEditor);
    }
    const record = slot;
    // A distinct binding object invalidates callbacks from a detached route.
    const binding: EditorInputs = Object.freeze({ readContext: inputs.readContext, prepareIdentity: inputs.prepareIdentity });
    record.binding = binding;
    const owns = () => slot === record && record.binding === binding;
    const canRelease = () => owns() && !record.running && (noWrite(record.controller.getSnapshot()) || record.controller.getSnapshot().status === 'saved');
    async function run(action: () => Promise<boolean>): Promise<boolean> {
      if (!owns() || record.running) return false;
      record.running = true;
      publishEditor();
      try { return owns() ? await action() : false; }
      finally { record.running = false; discardUnused(record); publishEditor(); }
    }
    const lease = Object.freeze({
      getSnapshot: () => owns() ? record.controller.getSnapshot() : null,
      subscribe(listener: () => void): () => void {
        if (!owns()) return () => {};
        return record.controller.subscribe(() => { if (owns()) listener(); });
      },
      canRelease,
      release(): boolean {
        if (!canRelease()) return false;
        record.binding = null;
        retire(record);
        publishEditor();
        return true;
      },
      /** On unexpected unmount retain any unresolved or committed attempt; do not re-key it. */
      detach(): boolean {
        if (!owns()) return false;
        record.binding = null;
        discardUnused(record);
        publishEditor();
        return true;
      },
      save: (rendered: CashFormContext) => run(() => record.controller.save(rendered)),
      retrySave: () => run(record.controller.retrySave),
      retryRefresh: () => run(record.controller.retryRefresh),
    });
    publishEditor();
    return lease;
  }

  function canManage(): boolean {
    const current = list.getSnapshot();
    return !slot && canManageAccounts() && !current.busy && current.read.status === 'ready';
  }
  return Object.freeze({
    list: Object.freeze({ getSnapshot: list.getSnapshot, subscribe: list.subscribe, refresh: list.refresh }),
    attachEditor,
    /** The root owner must retain and reconcile this slot before admitting another editor. */
    getEditor: () => editorSnapshot,
    subscribeEditor(listener: () => void): () => void { editorListeners.add(listener); return () => { editorListeners.delete(listener); }; },
    canManage,
    async manage(command: CashLifecycleCommand, revision: number): Promise<boolean> {
      if (!canManage()) return false;
      return list.manage(command, revision);
    },
  });
}
