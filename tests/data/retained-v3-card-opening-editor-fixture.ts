/** Historical v3 confirmation regression harness. Not shipped as a UI binding. */
import { isAccountAmountDraft } from '../../src/domain/money/amount-policy';
import { canConfirmCreditCardOpening, confirmCreditCardOpening, validateCreditCardForm,
  type CreditCardFormContext, type CreditCardOpeningConfirmation } from '../../src/features/accounts/application/shared-v6-account-form';
import type { createSharedV6AccountRuntime } from '../../src/features/accounts/application/shared-v6-account-runtime';

type Runtime = ReturnType<typeof createSharedV6AccountRuntime>;
type RuntimeView = ReturnType<Runtime['getSnapshot']>;
type Lease = NonNullable<ReturnType<Runtime['attachEditor']>>;
type Draft = Readonly<{
  source: string | null; scope: string | null; revision: number; inputGeneration: number;
  debt: string; rejected: boolean; confirmation: CreditCardOpeningConfirmation | null;
}>;
export type CreditCardOpeningEditorView = Readonly<{
  draft: Draft; source: string; inputKey: string; debt: string;
  rejected: boolean; confirmed: boolean; canConfirm: boolean; canSave: boolean;
  disabled: boolean; locked: boolean; running: boolean;
  editorId: number | null;
  editorStatus: NonNullable<RuntimeView['editor']>['status'] | null;
  canRetryRefresh: boolean;
}>;

const initial = (): Draft => Object.freeze({ source: null, scope: null, revision: 0, inputGeneration: 0,
  debt: '', rejected: false, confirmation: null });
function increment(value: number): number {
  if (!Number.isSafeInteger(value + 1)) throw new Error('Opening editor revision exhausted');
  return value + 1;
}
/** Include raw text, preference admission and ALL parent edit revisions,
 * even when a rejected edit or a restored value leaves the raw amount equal.
 * Never treat the supplied confirmation as authority. */
function source(context: CreditCardFormContext): string {
  return JSON.stringify([context.group, context.formRevision, context.moneyRevision, context.editRevision,
    context.draft, context.allowedCurrencies, context.interactionReady]);
}
function scope(context: CreditCardFormContext): string | null {
  return context.group === 'credit-card' && context.draft &&
    [context.formRevision, context.moneyRevision, context.editRevision].every(n => Number.isSafeInteger(n) && n >= 0) &&
    context.allowedCurrencies.includes(context.draft.currency)
    ? JSON.stringify([context.formRevision, context.moneyRevision, context.draft.currency]) : null;
}
function form(context: CreditCardFormContext, draft: Draft): CreditCardFormContext {
  const current = draft.source === source(context) && draft.scope !== null;
  return Object.freeze({ ...context, editRevision: draft.revision,
    interactionReady: context.interactionReady && current && !draft.rejected,
    confirmation: current && !draft.rejected ? draft.confirmation : null });
}
const editable = (status: string) => status === 'idle' || status === 'invalid';

/** Presentation binding only. One injected V6 runtime owns all financial
 * admission, identity allocation, Save, recovery and acknowledged reads.
 * The host supplies a synchronous current form read (including focus/overlay
 * and queued edit gates); no database or native provider is opened here. */
export function createCreditCardOpeningEditor(runtime: Runtime, readContext: () => CreditCardFormContext,
    clock: () => Date = () => new Date()) {
  let draft = initial();
  let lease: Lease | null = null;
  let active = false;
  const listeners = new Set<() => void>();
  function publish(next: Draft) {
    draft = Object.freeze(next);
    for (const listener of [...listeners]) { try { listener(); } catch { /* presentation observers cannot affect writes */ } }
  }
  function owned(snapshot = runtime.getSnapshot()) {
    return lease?.isCurrent() && snapshot.editor?.id === lease.id && snapshot.editor.attached ? snapshot.editor : null;
  }
  function blocksEdits(): boolean {
    const snapshot = runtime.getSnapshot(), editor = owned(snapshot);
    return !!editor && (snapshot.busy || !editable(editor.status));
  }
  function ready(snapshot: RuntimeView): boolean {
    const editor = owned(snapshot);
    return active && snapshot.status === 'ready' && !snapshot.busy && !snapshot.recovery && !snapshot.bankRecovery &&
      snapshot.rows !== null && (!snapshot.editor || !!editor && editable(editor.status));
  }
  /** Parent changes always invalidate confirmation, including rejected edits
   * and interaction changes. Currency/group/form lifetimes also clear debt.
   * A submitted editor is locked; no replacement command may be created. */
  function synchronize(): void {
    if (!active || blocksEdits()) return;
    const context = readContext(), key = source(context), nextScope = scope(context);
    if (key === draft.source && nextScope === draft.scope) return;
    const sameScope = nextScope !== null && nextScope === draft.scope;
    publish({ source: key, scope: nextScope, revision: increment(draft.revision),
      inputGeneration: sameScope ? draft.inputGeneration : increment(draft.inputGeneration),
      debt: sameScope ? draft.debt : '', rejected: sameScope && draft.rejected, confirmation: null });
  }
  function view(context: CreditCardFormContext, currentDraft = draft, snapshot = runtime.getSnapshot()): CreditCardOpeningEditorView {
    const key = source(context), sameScope = currentDraft.scope !== null && currentDraft.scope === scope(context);
    const editor = owned(snapshot), running = !!editor && snapshot.busy;
    const locked = !!editor && (running || !editable(editor.status));
    const current = sameScope && currentDraft.source === key;
    const projected = form(context, currentDraft);
    const confirmed = current && validateCreditCardForm(projected) !== null;
    const disabled = !ready(snapshot) || !current || !context.interactionReady;
    return Object.freeze({ draft: currentDraft, source: key,
      inputKey: (scope(context) ?? 'none') + ':' + currentDraft.inputGeneration,
      debt: sameScope ? currentDraft.debt : '', rejected: sameScope && currentDraft.rejected,
      confirmed, disabled, locked, running, editorId: editor?.id ?? null, editorStatus: editor?.status ?? null,
      canConfirm: !disabled && !confirmed && canConfirmCreditCardOpening(projected, currentDraft.debt),
      canSave: !disabled && confirmed, canRetryRefresh: active && editor?.status === 'saved-refresh-failed' && !running });
  }
  function live(displayed: CreditCardOpeningEditorView, exactDraft: boolean): CreditCardFormContext | null {
    if (!active || !ready(runtime.getSnapshot())) return null;
    const context = readContext();
    if (!context.interactionReady || displayed.source !== source(context) || draft.source !== displayed.source ||
        draft.scope === null || draft.scope !== scope(context) ||
        displayed.draft.inputGeneration !== draft.inputGeneration ||
        (exactDraft && displayed.draft !== draft)) return null;
    return context;
  }
  function edit(displayed: CreditCardOpeningEditorView, value: string): boolean {
    // Multiple native text events can arrive before React commits. Admit
    // same-input-lifetime edits, but never an old currency/form callback.
    const context = live(displayed, false);
    if (!context?.draft) return false;
    const accepted = isAccountAmountDraft(context.draft.currency, value);
    publish({ ...draft, revision: increment(draft.revision), debt: accepted ? value : draft.debt,
      rejected: !accepted, confirmation: null });
    return accepted;
  }
  function confirm(displayed: CreditCardOpeningEditorView): boolean {
    const context = live(displayed, true);
    if (!context || !displayed.canConfirm || draft.rejected) return false;
    const projected = form(context, draft);
    if (!canConfirmCreditCardOpening(projected, draft.debt)) return false;
    let confirmation: CreditCardOpeningConfirmation | null;
    try { confirmation = confirmCreditCardOpening(projected, draft.debt, clock().toISOString()); }
    catch { return false; }
    // The supplied clock and observers must not let stale values become confirmed.
    if (!confirmation || !live(displayed, true)) return false;
    publish({ ...draft, confirmation });
    return true;
  }
  function liveForm() {
    const context = readContext();
    const current = form(context, draft);
    return Object.freeze({ kind: 'credit-card' as const,
      context: Object.freeze({ ...current, interactionReady: active && current.interactionReady }) });
  }
  async function save(displayed: CreditCardOpeningEditorView): Promise<boolean> {
    const context = live(displayed, true);
    if (!context || !displayed.canSave) return false;
    const expected = form(context, draft), value = validateCreditCardForm(expected);
    if (!value) return false;
    if (!lease?.isCurrent()) {
      lease = runtime.attachEditor(liveForm);
      if (!lease) return false;
    }
    const actual = validateCreditCardForm(liveForm().context);
    if (!actual || actual.origin !== value.origin) return false;
    // Reuse the shared runtime's current-origin, sole-lease and atomic Save
    // checks. A true return means handled, NOT necessarily saved.
    return lease.save(Object.freeze({ kind: 'credit-card', context: expected }));
  }
  async function retryRefresh(displayed: CreditCardOpeningEditorView): Promise<boolean> {
    const snapshot = runtime.getSnapshot(), editor = owned(snapshot);
    if (!active || !lease?.isCurrent() || snapshot.busy || editor?.status !== 'saved-refresh-failed' ||
        !displayed.canRetryRefresh || displayed.editorId !== editor.id || displayed.draft !== draft) return false;
    return lease.retryRefresh();
  }
  return Object.freeze({
    getSnapshot: () => draft,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    activate() { if (active) return; active = true; synchronize(); },
    deactivate() {
      active = false;
      if (lease && !lease.release()) lease.detach();
      lease = null;
      // Re-entering the host cannot reuse a prior confirmation or input callback.
      publish({ ...initial(), revision: increment(draft.revision), inputGeneration: increment(draft.inputGeneration) });
    },
    synchronize, view, edit, confirm, save, retryRefresh, blocksEdits,
    isRunning: () => !!owned() && runtime.getSnapshot().busy,
    isSaved: () => {
      const snapshot = runtime.getSnapshot();
      return active && snapshot.status === 'ready' && !snapshot.busy && !snapshot.recovery &&
        !snapshot.bankRecovery && owned(snapshot)?.status === 'saved';
    },
  });
}
