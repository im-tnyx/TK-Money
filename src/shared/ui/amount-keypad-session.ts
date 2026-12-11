import { createCalculatorDraft, pressCalculatorKey, replaceCalculatorDraft, type CalculatorDraft, type CalculatorKey, type CalculatorPolicy } from '../../domain/money/calculator';
import type { EditorInputHandle } from './editor-input-focus';

export type AmountKeypadTarget = Readonly<{
  id: string;
  label: string;
  value: string;
  policy: CalculatorPolicy;
  input: EditorInputHandle;
  isCurrent: () => boolean;
  apply: (amount: string) => void;
}>;
export type AmountKeypadSession = Readonly<{ target: AmountKeypadTarget; draft: CalculatorDraft }>;
export type AmountKeypadPublication = Readonly<{ session: AmountKeypadSession | null; revision: number }>;

/** A single route-local ticket. Delayed keypad/native events cannot write to a
 * newly focused field, changed currency, detached editor or previous route. */
export function createAmountKeypadSession(onChange: (publication: AmountKeypadPublication) => void, onKeyAdmitted: () => void = () => {}) {
  let active: AmountKeypadSession | null = null;
  let enabled = false;
  let focused = false;
  let settling = false;
  let applying = false;
  let revision = 0;
  // Publish a new identity even when React batches open and close into a
  // null-to-null render. Only the exact closed revision can settle Save.
  function publish(next: AmountKeypadSession | null) {
    active = next;
    onChange({ session: next, revision: ++revision });
  }
  function dismiss(blur = true): boolean {
    const previous = active;
    if (!previous) return false;
    settling = true;
    publish(null);
    if (blur && previous.target.input.isFocused()) previous.target.input.blur();
    return true;
  }
  function current(target: AmountKeypadTarget): AmountKeypadSession | null {
    if (applying || !active || active.target !== target) return null;
    if (!enabled || !focused || !target.isCurrent() || !target.input.isFocused()) {
      dismiss();
      return null;
    }
    return active;
  }
  return {
    setEnabled(value: boolean) { enabled = value; if (!value) dismiss(); },
    setFocused(value: boolean) { focused = value; if (!value) dismiss(); },
    open(target: AmountKeypadTarget) {
      if (!enabled || !focused || applying || !target.isCurrent() || !target.input.isFocused()) return;
      if (active?.target.id === target.id && active.target.input === target.input) return;
      const previous = active;
      const draft = createCalculatorDraft(target.value, target.policy);
      publish({ target, draft });
      if (previous && previous.target.input !== target.input && previous.target.input.isFocused()) previous.target.input.blur();
    },
    replace(target: AmountKeypadTarget, text: string) {
      const session = current(target);
      if (session) publish({ target, draft: replaceCalculatorDraft(session.draft, text, target.policy) });
    },
    press(target: AmountKeypadTarget, key: CalculatorKey) {
      const session = current(target);
      if (!session) return;
      // One feedback event per admitted key, including a key that produces a
      // validation error. Stale events and passive lifecycle cleanup are silent.
      try { onKeyAdmitted(); } catch { /* Haptics must not block amount entry. */ }
      const step = pressCalculatorKey(session.draft, key, target.policy);
      if (step.accepted === undefined) { publish({ target, draft: step.draft }); return; }
      // Keep Save blocked synchronously until the amount dispatch and the
      // closed-keypad render have both settled. '=' never reaches this path.
      settling = true;
      applying = true;
      try {
        target.apply(step.accepted);
      } catch {
        applying = false;
        if (active?.target === target) publish({ target, draft: { ...session.draft, error: 'Amount could not be applied.' } });
        return;
      }
      dismiss();
    },
    blur(id: string, input: EditorInputHandle) {
      if (active?.target.id === id && active.target.input === input) dismiss(false);
    },
    invalidate(id: string) { if (active?.target.id === id) dismiss(); },
    cancel(target: AmountKeypadTarget) { if (active?.target === target) dismiss(); },
    dismiss,
    activeTarget() { return active?.target ?? null; },
    blocksSave() { return active !== null || settling; },
    rendered(publication: AmountKeypadPublication) {
      if (publication.revision === revision && publication.session === null && active === null) {
        settling = false; applying = false;
      }
    },
  };
}

export type AmountKeypadTapPoint = Readonly<{ id: string; x: number; y: number }>;

/** Observe a single outside tap without taking the native responder.
 * Capture its starting ticket; a later focus change cannot cancel a new one. */
export function createAmountKeypadOutsideTap(slop: number, cancel: (target: AmountKeypadTarget) => void) {
  let start: { target: AmountKeypadTarget; point: AmountKeypadTapPoint } | null = null;
  const reset = () => { start = null; };
  const sameTap = (point: AmountKeypadTapPoint | null) => start !== null && point !== null &&
    start.point.id === point.id && Math.hypot(point.x - start.point.x, point.y - start.point.y) <= slop;
  return {
    begin(target: AmountKeypadTarget, point: AmountKeypadTapPoint) { start = { target, point }; },
    move(point: AmountKeypadTapPoint | null) { if (!sameTap(point)) reset(); },
    finish(point: AmountKeypadTapPoint | null) {
      const ticket = start && sameTap(point) ? start.target : null;
      reset();
      if (ticket) cancel(ticket);
    },
    reset,
  };
}
