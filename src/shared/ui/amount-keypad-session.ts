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

/** A single route-local ticket. Delayed keypad/native events cannot write to a
 * newly focused field, changed currency, detached editor or previous route. */
export function createAmountKeypadSession(onChange: (session: AmountKeypadSession | null) => void) {
  let active: AmountKeypadSession | null = null;
  let enabled = false;
  let focused = false;
  let settling = false;
  let applying = false;
  function publish(next: AmountKeypadSession | null) { active = next; onChange(next); }
  function dismiss(blur = true): boolean {
    const previous = active;
    if (!previous) return false;
    settling = true;
    publish(null);
    if (blur && previous.target.input.isFocused()) previous.target.input.blur();
    return true;
  }
  function current(target: AmountKeypadTarget): AmountKeypadSession | null {
    if (!active || active.target !== target) return null;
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
    blocksSave() { return active !== null || settling; },
    rendered(session: AmountKeypadSession | null) {
      if (active === session && session === null) { settling = false; applying = false; }
    },
  };
}
