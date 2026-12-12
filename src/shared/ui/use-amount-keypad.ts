import { createContext, useCallback, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, findNodeHandle, type GestureResponderEvent, type ViewProps } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { amountKeypadTokens } from '../theme/tokens';
import { createAmountKeypadOutsideTap, createAmountKeypadSession, type AmountKeypadPublication, type AmountKeypadSession, type AmountKeypadTarget } from './amount-keypad-session';
import { EditorInputFocusContext, type EditorInputHandle, type EditorRevealHandle } from './editor-input-focus';
import type { InputFieldKeyboardControl } from './input-field';

type AmountKeypadContextValue = {
  session: AmountKeypadSession | null;
  controller: ReturnType<typeof createAmountKeypadSession>;
};
export const AmountKeypadContext = createContext<AmountKeypadContextValue | null>(null);

export type AmountKeypadTouchHandlers = Pick<ViewProps, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel'>;
type KeypadHost = AmountKeypadContextValue & { publication: AmountKeypadPublication; outsideTouches: AmountKeypadTouchHandlers; cancelOutsideTap: () => void };

function touchPoint(event: GestureResponderEvent) {
  return { id: String(event.nativeEvent.identifier), x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
}

export function useAmountKeypad(enabled: boolean): KeypadHost {
  const { tap } = useHapticFeedback();
  const [publication, setPublication] = useState<AmountKeypadPublication>({ session: null, revision: 0 });
  const { session } = publication;
  const [controller] = useState(() => createAmountKeypadSession(setPublication, tap));
  const [outsideTap] = useState(() => createAmountKeypadOutsideTap(amountKeypadTokens.touchSlop, controller.cancel));
  useLayoutEffect(() => { controller.setEnabled(enabled); if (!enabled) outsideTap.reset(); }, [controller, enabled, outsideTap]);
  useLayoutEffect(() => { controller.rendered(publication); }, [controller, publication]);
  useFocusEffect(useCallback(() => {
    controller.setFocused(true);
    const back = BackHandler.addEventListener('hardwareBackPress', () => controller.dismiss());
    return () => { back.remove(); outsideTap.reset(); controller.setFocused(false); };
  }, [controller, outsideTap]));
  const outsideTouches: AmountKeypadTouchHandlers = {
    onTouchStart: event => {
      outsideTap.reset();
      const target = controller.activeTarget();
      if (!target || !target.input.isFocused() || event.nativeEvent.touches.length !== 1) return;
      // Do not dismiss on touches inside the native amount input itself.
      const handle = findNodeHandle(target.input);
      if (handle === null || String(event.nativeEvent.target) === String(handle)) return;
      outsideTap.begin(target, touchPoint(event));
    },
    onTouchMove: event => outsideTap.move(event.nativeEvent.touches.length === 1 ? touchPoint(event) : null),
    onTouchEnd: event => outsideTap.finish(event.nativeEvent.touches.length === 0 ? touchPoint(event) : null),
    onTouchCancel: outsideTap.reset,
  };
  return { controller, session, publication, outsideTouches, cancelOutsideTap: outsideTap.reset };
}

type AmountFieldOptions = {
  fieldKey: string;
  field?: string;
  formKey?: string;
  label: string;
  currency: string;
  value: string;
  allowNegative: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
};

/** The existing native input is still the only visible amount/expression.
 * Without a route keypad host, preserve the original native input behavior. */
export function useAmountField(options: AmountFieldOptions) {
  const context = useContext(AmountKeypadContext);
  const editor = useContext(EditorInputFocusContext);
  const instance = useId();
  const id = instance + ':' + options.fieldKey;
  const controller = context?.controller;
  const latest = useRef({ ...options, id });
  const revealRef = useRef<EditorRevealHandle | null>(null);
  const active = context?.session?.target.id === id ? context.session : null;
  const target = active?.target;
  useLayoutEffect(() => {
    latest.current = { ...options, id };
    if (target && !target.isCurrent()) controller?.cancel(target);
  });
  useLayoutEffect(() => {
    if (options.disabled) controller?.invalidate(id);
    return () => { controller?.invalidate(id); };
  }, [controller, id, options.disabled]);
  useLayoutEffect(() => {
    if (active?.target.input.isFocused()) editor?.change(active.target.input, active.draft.error ? revealRef.current : null);
  }, [active, editor]);

  function open(input: EditorInputHandle) {
    const origin = latest.current;
    if (!controller || origin.id !== id || origin.disabled) return;
    const ticket: AmountKeypadTarget = {
      id, label: origin.label, value: origin.value, input, field: origin.field, formKey: origin.formKey,
      policy: { currency: origin.currency, allowNegative: origin.allowNegative },
      isCurrent: () => latest.current.id === id && !latest.current.disabled &&
        latest.current.field === origin.field && latest.current.formKey === origin.formKey &&
        latest.current.currency === origin.currency && latest.current.allowNegative === origin.allowNegative &&
        latest.current.value === origin.value,
      apply: (amount) => latest.current.onChange(amount),
    };
    controller.open(ticket);
  }
  const control: InputFieldKeyboardControl | undefined = controller ? {
    beforeFocus: (input) => {
      // Dismiss the previous ordinary IME before this native input receives
      // focus. Do not dismiss (and blur) the new amount input after focus.
      if (!input.isFocused() && Keyboard.isVisible()) Keyboard.dismiss();
      if (input.isFocused()) open(input);
    },
    onFocus: open,
    onBlur: input => { if (!input.isFocused()) controller.blur(id, input); },
    onSubmit: () => { if (target) controller.press(target, 'OK'); },
  } : undefined;
  return {
    control,
    value: active?.draft.text ?? options.value,
    error: active?.draft.error ?? null,
    revealRef,
    onChange: controller ? (text: string) => { if (target) controller.replace(target, text); } : options.onChange,
  };
}
