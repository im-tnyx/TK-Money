import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';
import type { SharedV10FormContext } from './application/shared-v10-account-runtime';
import type { V10EditorLease } from './application/investment-confirmation-interaction';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;

/** Admit one Add mount from its exact displayed entry. Retain the actual
 * composition runtime while its own editor publishes. A released unsaved
 * review may re-enter only at the same verified revision; a saved or
 * detached session is retired. Never adopt a different owner's runtime. */
export function bindIntegratedAddAccount(adapter: Adapter, entry: IntegratedAccountEntry, isSceneCurrent: () => boolean = () => true) {
  if (entry.target.kind !== 'add' || !adapter.isEntryCurrent(entry, isSceneCurrent)) return null;
  const admittedRuntime = adapter.getRuntime(entry.snapshot);
  if (!admittedRuntime) return null;
  const runtime = admittedRuntime;
  let expected = entry.snapshot;
  let held: V10EditorLease | null = null;
  let retired = false;
  function isCurrent(): boolean {
    const shown = adapter.getSnapshot();
    if (!isSceneCurrent() || retired || shown.status !== 'runtime' || adapter.getRuntime(shown) !== runtime) return false;
    return held ? held.isCurrent() && shown.value.editor?.id === held.id && shown.value.editor.attached
      : shown === expected && adapter.getStatus(shown).entryAllowed;
  }
  function attachEditor(readContext: () => SharedV10FormContext): V10EditorLease | null {
    if (held || !isCurrent()) return null;
    const lease = runtime.attachEditor(() => {
      if (!isSceneCurrent()) throw new Error('Account editor scene retired');
      return readContext();
    });
    if (!lease) return null;
    held = lease;
    return Object.freeze({ ...lease,
      isCurrent: () => isCurrent() && lease.isCurrent(),
      save: (...args: Parameters<V10EditorLease['save']>) => isCurrent() ? lease.save(...args) : Promise.resolve(false),
      reviewLoan: (...args: Parameters<V10EditorLease['reviewLoan']>) => isCurrent() ? lease.reviewLoan(...args) : null,
      reviewInvestment: (...args: Parameters<V10EditorLease['reviewInvestment']>) => isCurrent() ? lease.reviewInvestment(...args) : null,
      confirmLoan: (...args: Parameters<V10EditorLease['confirmLoan']>) => isCurrent() ? lease.confirmLoan(...args) : Promise.resolve(false),
      confirmInvestment: (...args: Parameters<V10EditorLease['confirmInvestment']>) => isCurrent() ? lease.confirmInvestment(...args) : Promise.resolve(false),
      retryRefresh: () => isCurrent() ? lease.retryRefresh() : Promise.resolve(false),
      release() {
        const before = adapter.getSnapshot();
        const current = isCurrent();
        const released = lease.release();
        if (released && held === lease) {
          held = null;
          const after = adapter.getSnapshot();
          if (current && before.status === 'runtime' && before.value.editor?.id === lease.id &&
              (before.value.editor.status === 'idle' || before.value.editor.status === 'invalid') &&
              after.status === 'runtime' && adapter.getRuntime(after) === runtime &&
              after.value.revision === before.value.revision && adapter.getStatus(after).entryAllowed) {
            expected = after;
          } else retired = true;
        }
        return released;
      },
      detach() {
        const detached = lease.detach();
        if (detached && held === lease) { held = null; retired = true; }
        return detached;
      },
    });
  }
  return Object.freeze({ runtime, isCurrent, attachEditor });
}

export type IntegratedAddBinding = NonNullable<ReturnType<typeof bindIntegratedAddAccount>>;
export type IntegratedAddOptions = Readonly<{
  binding: IntegratedAddBinding | null;
  isCurrent: () => boolean;
  isSceneCurrent?: () => boolean;
  onExit: (toAccount: boolean) => void;
}>;
