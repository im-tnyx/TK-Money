import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { validateSharedV8Form } from './application/shared-v8-account-runtime';
import type { SharedV9FormContext } from './application/shared-v9-account-runtime';
import { createLoanConfirmationInteraction, loanReviewOrigin, type LoanReviewState, type V9Runtime,
  type V9EditorLease } from './application/loan-confirmation-interaction';

type Interaction = NonNullable<ReturnType<typeof createLoanConfirmationInteraction>>;
type Binding = Readonly<{ runtime: V9Runtime; lease: V9EditorLease }>;
type Presentation = Readonly<{ state: LoanReviewState; active: boolean }>;
const emptySubscribe = (_listener: () => void) => () => {};
const emptySnapshot = () => null;
const editable = (status: string | undefined) => status === 'idle' || status === 'invalid';

/** Explicitly injected isolated owner only. No provider lookup, database
 * opener or fallback to another version. The caller must keep one runtime
 * for the lifetime of this screen, and supply a live focus/edit gate. */
export function useV9AccountEditor(runtime: V9Runtime | null, rendered: SharedV9FormContext,
    readContext: () => SharedV9FormContext, focused: () => boolean) {
  const { tap } = useHapticFeedback();
  const state = useSyncExternalStore<ReturnType<V9Runtime['getSnapshot']> | null>(
    runtime?.subscribe ?? emptySubscribe, runtime?.getSnapshot ?? emptySnapshot);
  const live = useRef(readContext), focus = useRef(focused);
  useLayoutEffect(() => { live.current = readContext; focus.current = focused; });
  const bindingRef = useRef<Binding | null>(null);
  const [binding, setBinding] = useState<Binding | null>(null);
  const reviewRef = useRef<Interaction | null>(null);
  const [presentation, setPresentation] = useState<Presentation | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      reviewRef.current = null;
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
  function hasActiveReview() { return reviewRef.current !== null; }
  function dismissReview(expected?: LoanReviewState) {
    const machine = reviewRef.current, current = machine?.getSnapshot();
    if (!machine || !current || (expected && current !== expected) || !machine.dismiss(current)) return false;
    reviewRef.current = null;
    if (mounted.current) setPresentation({ state: current, active: false });
    const b = liveBinding();
    if (b && b.lease.release()) { bindingRef.current = null; if (mounted.current) setBinding(null); }
    return true;
  }
  const dismissOnBlur = useRef(dismissReview);
  useLayoutEffect(() => { dismissOnBlur.current = dismissReview; });
  useFocusEffect(useCallback(() => () => { dismissOnBlur.current(); }, []));
  function readyNow() {
    if (!mounted.current || !runtime || !focus.current()) return false;
    const now = runtime.getSnapshot(), b = liveBinding();
    return now.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery &&
      !!now.rows && (!now.editor || (b?.runtime === runtime && now.editor.id === b.lease.id && editable(now.editor.status)));
  }
  function admitted(form: SharedV9FormContext): string | null {
    return form.kind === 'loan' ? loanReviewOrigin(form) : validateSharedV8Form(form)?.origin ?? null;
  }
  const canSave = !!runtime && state?.status === 'ready' && !state.busy && !state.recovery && !state.bankRecovery &&
    !!state.rows && (!state.editor || !!owned) && !locked && !presentation?.active && admitted(rendered) !== null;
  function save() {
    if (!readyNow() || hasActiveReview() || !runtime) return;
    const expected = admitted(rendered), fresh = admitted(live.current());
    if (expected === null || expected !== fresh) return;
    let b = liveBinding();
    if (b && b.runtime !== runtime) return;
    if (!b) {
      const lease = runtime.attachEditor(() => live.current());
      if (!lease) return;
      b = Object.freeze({ runtime, lease });
      bindingRef.current = b;
      setBinding(b);
    }
    setNotice(null);
    if (rendered.kind !== 'loan') {
      void b.lease.save(rendered);
      return;
    }
    const machine = createLoanConfirmationInteraction(b.lease, rendered, () => live.current(), readyNow);
    const initial = machine?.getSnapshot();
    if (!machine || !initial) {
      if (b.lease.release()) { bindingRef.current = null; setBinding(null); }
      return;
    }
    reviewRef.current = machine;
    tap();
    setPresentation({ state: initial, active: true });
  }
  function chooseModel(expected: LoanReviewState) {
    const machine = reviewRef.current;
    if (!machine) return;
    if (!machine.chooseModel(expected)) {
      if (machine.getSnapshot() === expected) { dismissReview(expected); setNotice('Loan review changed. Review the current terms again.'); }
      return;
    }
    const next = machine.getSnapshot();
    if (next) { tap(); setPresentation({ state: next, active: true }); }
  }
  async function confirm(expected: LoanReviewState) {
    const machine = reviewRef.current;
    if (!machine || machine.getSnapshot() !== expected || expected.phase !== 'review') return;
    const result = machine.confirm(expected);
    if (machine.getSnapshot() !== null) {
      dismissReview(expected);
      setNotice('Loan review changed. Review the current terms again.');
      return;
    }
    reviewRef.current = null;
    setPresentation({ state: expected, active: false });
    tap();
    const accepted = await result.catch(() => false);
    if (mounted.current && !accepted) setNotice('Loan confirmation expired. Review the current terms again.');
  }
  const savedEditorId = owned?.status === 'saved' && !running ? String(owned.id) : null;
  function isSavedEditor(id: string): boolean {
    const b = liveBinding(), now = b?.runtime.getSnapshot();
    return !!(mounted.current && b && b.runtime === runtime && String(b.lease.id) === id &&
      now?.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery &&
      now.editor?.id === b.lease.id && now.editor.attached && now.editor.status === 'saved');
  }
  function retryRefresh() {
    const b = liveBinding();
    if (mounted.current && b && !isRunning() && b.runtime.getSnapshot().editor?.status === 'saved-refresh-failed') {
      tap(); void b.lease.retryRefresh();
    }
  }
  let detail = rendered.kind === 'loan' ? 'Review the Basic Loan schedule before saving. EMI and interest rate are needed for calculation.' : 'Review the current account details.';
  switch (owned?.status) {
    case 'preparing': case 'saving': detail = 'Saving synthetic account. Keep this screen open.'; break;
    case 'refreshing': detail = 'Account saved. Refreshing the account list.'; break;
    case 'saved': detail = 'Account saved. Returning to Account. Use Close if navigation does not complete.'; break;
    case 'saved-refresh-failed': detail = 'Account saved. Retry only the list refresh, or use Close for Account recovery.'; break;
    case 'recovery-required': detail = 'Save requires reconciliation. Use Close for Account recovery; do not submit another Save.'; break;
    case 'invalid': detail = 'Check the current account draft and review again.'; break;
    default:
      if (state?.recovery || state?.bankRecovery) detail = 'Resolve pending recovery on Account before saving.';
      else if (state?.status !== 'ready') detail = 'Initialize isolated account storage first.';
      else if (state.editor && !owned) detail = 'Another editor owns this runtime.';
  }
  return { canSave, save, locked, running, isRunning, blocksEdits, savedEditorId, isSavedEditor,
    message: runtime ? 'Synthetic test storage only. Do not enter real financial data. ' + (notice ?? detail) : null,
    onRetryRefresh: owned?.status === 'saved-refresh-failed' && !running ? retryRefresh : undefined,
    hasActiveReview, dismissReview, reviewActive: presentation?.active === true,
    loanReview: presentation ? { ...presentation,
      onChoose: () => chooseModel(presentation.state), onConfirm: () => { void confirm(presentation.state); },
    } : null,
  };
}
