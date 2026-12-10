import { useLayoutEffect, useRef, useState } from 'react';
import { useSyntheticAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { validateSharedForm, type SharedFormContext } from './application/shared-account-form';
import type { createSharedAccountRuntime } from './application/shared-account-runtime';

type Runtime = ReturnType<typeof createSharedAccountRuntime>;
type Lease = NonNullable<ReturnType<Runtime['attachEditor']>>;
type Binding = Readonly<{ runtime: Runtime; lease: Lease }>;
const editable = (status: string | undefined) => status === 'idle' || status === 'invalid';

/** One confirmed Save binds the sole shared runtime editor. No native/SQL
 * access here, no new command after a known or uncertain commit. */
export function useSyntheticSharedEditor(rendered: SharedFormContext, readContext: () => SharedFormContext, allowLegacy = true) {
  const { root, snapshot, synthetic } = useSyntheticAccountsRoot();
  const { tap } = useHapticFeedback();
  const enabled = __DEV__ && synthetic && allowLegacy;
  const runtime = enabled && snapshot?.status === 'shared' ? snapshot.runtime : null;
  const state = snapshot?.status === 'shared' ? snapshot.value : null;
  const live = useRef(readContext);
  useLayoutEffect(() => { live.current = readContext; }, [readContext]);
  const bindingRef = useRef<Binding | null>(null);
  const [binding, setBinding] = useState<Binding | null>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const b = bindingRef.current;
      if (b && !b.lease.release()) b.lease.detach();
      bindingRef.current = null;
    };
  }, []);
  const owned = binding && binding.runtime === runtime && state?.editor?.id === binding.lease.id &&
    state.editor.attached ? state.editor : null;
  const running = !!owned && !!state?.busy;
  const locked = !!owned && (running || !editable(owned.status));
  function liveBinding() {
    const b = bindingRef.current;
    return b?.lease.isCurrent() ? b : null;
  }
  function isRunning() {
    const b = liveBinding();
    return !!b && b.runtime.getSnapshot().busy;
  }
  function blocksEdits() {
    const b = liveBinding();
    return !!b && (b.runtime.getSnapshot().busy || !editable(b.runtime.getSnapshot().editor?.status));
  }
  const savedEditorId = owned?.status === 'saved' && !running ? String(owned.id) : null;
  function isSavedEditor(id: string): boolean {
    const b = liveBinding();
    const now = root?.getSnapshot();
    if (!mounted.current || !b || String(b.lease.id) !== id || now?.status !== 'shared' || now.runtime !== b.runtime) return false;
    const current = b.runtime.getSnapshot();
    return current.status === 'ready' && !current.busy && !current.recovery && !current.bankRecovery &&
      current.editor?.id === b.lease.id && current.editor.attached && current.editor.status === 'saved';
  }
  const canSave = !!runtime && state?.status === 'ready' && !state.busy && !state.recovery && !state.bankRecovery &&
    !!state.rows && (!state.editor || !!owned) && !locked && !!validateSharedForm(rendered);
  function save() {
    const now = root?.getSnapshot();
    if (!mounted.current || !enabled || !runtime || now?.status !== 'shared' || now.runtime !== runtime ||
        now.value.status !== 'ready' || now.value.busy || now.value.recovery || now.value.bankRecovery || blocksEdits()) return;
    const expected = validateSharedForm(rendered);
    const current = validateSharedForm(live.current());
    if (!expected || !current || expected.origin !== current.origin) return;
    let b = liveBinding();
    if (b && b.runtime !== runtime) return;
    if (!b) {
      const lease = runtime.attachEditor(() => live.current());
      if (!lease) return;
      b = Object.freeze({ runtime, lease });
      bindingRef.current = b;
      setBinding(b);
    }
    void b.lease.save(rendered);
  }
  function retryRefresh() {
    const b = liveBinding();
    if (mounted.current && b && !isRunning() && b.runtime.getSnapshot().editor?.status === 'saved-refresh-failed') {
      tap();
      void b.lease.retryRefresh();
    }
  }
  let message: string | null = null;
  if (enabled && (rendered.group === 'cash' || rendered.group === 'bank' || owned)) {
    let detail = 'Enter a name. Opening balance is optional; leave it blank for zero.';
    switch (owned?.status) {
      case 'preparing': case 'saving': detail = 'Saving synthetic account. Keep this screen open.'; break;
      case 'refreshing': detail = 'Account saved. Refreshing the account list.'; break;
      case 'saved': detail = 'Account saved. Returning to Account. Use Close if navigation does not complete.'; break;
      case 'saved-refresh-failed': detail = 'Account saved. Retry only the list refresh, or use Close for Account recovery.'; break;
      case 'recovery-required': detail = 'Save requires reconciliation. Use Close for Account recovery; do not submit another Save.'; break;
      case 'invalid': detail = 'Check the current account draft before saving.'; break;
      default:
        if (snapshot?.status === 'legacy-recovery' || snapshot?.status === 'prior-create-recovery' || state?.recovery || state?.bankRecovery) detail = 'Resolve pending recovery on Account before saving.';
        else if (!runtime || state?.status !== 'ready') detail = 'Initialize synthetic account storage on Account first.';
        else if (state.editor && !owned) detail = 'Another editor owns this runtime. Return to Account.';
    }
    message = 'Synthetic test storage only. Do not enter real financial data. ' + detail;
  }
  return { canSave, save, locked, blocksEdits, running, isRunning, message, savedEditorId, isSavedEditor,
    onRetryRefresh: owned?.status === 'saved-refresh-failed' && !running ? retryRefresh : undefined };
}
