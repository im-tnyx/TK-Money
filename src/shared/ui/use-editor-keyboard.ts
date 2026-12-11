import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View, type LayoutChangeEvent } from 'react-native';

import type { EditorInputHandle, EditorRevealHandle } from './editor-input-focus';
import { createEditorKeyboardWorkGate, resolveAndroidEditorKeyboardTop, resolveAndroidEditorViewportHeight, resolveEditorKeyboardInset, resolveEditorKeyboardTop, resolveFocusedScrollOffset } from './keyboard-viewport-policy';

type EditorKeyboardOptions = {
  enabled: boolean;
  reduceMotion: boolean;
  topClearance: number;
  bottomClearance: number;
  bottomSafeArea: number;
  customDockActive?: boolean;
};

type AndroidViewportBaseline = {
  bottom: number;
  bottomSafeArea: number;
  screenWidth: number;
  screenHeight: number;
};

/** Route-local keyboard viewport and focus reveal. The outer host is measured
 * independently of its own inset; only residual overlap is removed. */
export function useEditorKeyboard(options: EditorKeyboardOptions) {
  const hostRef = useRef<ComponentRef<typeof View>>(null);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const focused = useRef<EditorInputHandle | null>(null);
  const revealTarget = useRef<EditorRevealHandle | null>(null);
  // A native text/layout update can change the scroll offset without a new
  // focus event. Repair only during the current input's typing session.
  const typingInput = useRef<EditorInputHandle | null>(null);
  const keyboardFrame = useRef<KeyboardEvent['endCoordinates'] | undefined>(undefined);
  const closedAndroidViewport = useRef<AndroidViewportBaseline | null>(null);
  const active = useRef(false);
  const gateRef = useRef<ReturnType<typeof createEditorKeyboardWorkGate> | null>(null);
  if (gateRef.current === null) gateRef.current = createEditorKeyboardWorkGate();
  const workGate = gateRef.current;
  const pendingFrame = useRef<number | null>(null);
  const viewportHeight = useRef(0);
  const contentHeight = useRef(0);
  const offset = useRef(0);
  const config = useRef(options);
  const appliedInset = useRef<number | null>(null);
  const [keyboardInset, setKeyboardInset] = useState<number | null>(null);
  const [nativeKeyboardVisible, setNativeKeyboardVisible] = useState(false);

  const cancel = useCallback(() => {
    workGate.invalidate();
    if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
    pendingFrame.current = null;
  }, [workGate]);

  const schedule = useCallback(() => {
    cancel();
    if (!active.current || !config.current.enabled) return;
    const request = workGate.capture();
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = null;
      const host = hostRef.current;
      if (!host) return;
      const input = focused.current;
      const current = () => active.current && config.current.enabled &&
        request.isCurrent() && hostRef.current === host;
      const ownsFocus = () => input !== null && focused.current === input && input.isFocused();

      host.measureInWindow((_x, y, _width, height) => {
        if (!current()) return;
        const screen = Dimensions.get('screen');
        const frame = keyboardFrame.current;
        const reportedTop = resolveEditorKeyboardTop(Platform.OS, screen, frame);
        // IME visibility owns the inset, not a transient native focus query.
        // Keep the viewport stable while the keyboard is still on screen.
        let keyboardTop = reportedTop;

        if (Platform.OS === 'android') {
          let baseline = closedAndroidViewport.current;
          if (baseline && (baseline.screenWidth !== screen.width || baseline.screenHeight !== screen.height)) {
            baseline = null;
            closedAndroidViewport.current = null;
          }
          // Capture a genuinely unfocused, keyboard-closed host. Keep the
          // larger settled bottom during hide/resize transitions; a smaller
          // transient measurement must not become the next IME baseline.
          if (!frame && !ownsFocus() && !Keyboard.metrics() &&
              Number.isFinite(y) && Number.isFinite(height) && height > 0 &&
              (!baseline || y + height >= baseline.bottom)) {
            baseline = {
              bottom: y + height, bottomSafeArea: config.current.bottomSafeArea,
              screenWidth: screen.width, screenHeight: screen.height,
            };
            closedAndroidViewport.current = baseline;
          }
          if (keyboardTop !== null && frame) {
            keyboardTop = resolveAndroidEditorKeyboardTop(
              keyboardTop, frame.height, baseline?.bottom ?? screen.height,
              baseline?.bottomSafeArea ?? config.current.bottomSafeArea,
            );
          }
        }

        const nextInset = resolveEditorKeyboardInset(y, height, keyboardTop);
        if (nextInset !== appliedInset.current) {
          appliedInset.current = nextInset;
          setKeyboardInset(nextInset);
          // Re-measure after the committed inset and native layout, not against
          // the old viewport or an assumed full keyboard height.
          return;
        }
        const content = contentRef.current;
        const scroll = scrollRef.current;
        if (!input || !ownsFocus() || !content || !scroll || !request.canReveal()) return;
        // Measure the active field and its error together when requested.
        // The native TextInput still owns focus and all reveal admission.
        const region = revealTarget.current ?? input;
        region.measureLayout(content, (_left, fieldTop, _fieldWidth, fieldHeight) => {
          if (!current() || !ownsFocus() || !request.canReveal() ||
              contentRef.current !== content || scrollRef.current !== scroll ||
              (revealTarget.current ?? input) !== region) return;
          const { topClearance, bottomClearance, bottomSafeArea, reduceMotion } = config.current;
          const visibleHeight = Platform.OS === 'android'
            ? resolveAndroidEditorViewportHeight(viewportHeight.current, height, nextInset ?? bottomSafeArea)
            : viewportHeight.current;
          const target = resolveFocusedScrollOffset({
            offset: offset.current, viewportHeight: visibleHeight,
            contentHeight: contentHeight.current, fieldTop, fieldHeight, topClearance, bottomClearance,
          });
          // Initial focus may animate; a typing repair must not restart an
          // animation on every character or chase an intermediate offset.
          if (target !== null) scroll.scrollTo({ y: target, animated: !reduceMotion && typingInput.current !== input });
        }, () => { /* A detached/replaced native input cannot scroll this editor. */ });
      });
    });
  }, [cancel, workGate]);

  const { enabled, reduceMotion, topClearance, bottomClearance, bottomSafeArea, customDockActive } = options;
  useLayoutEffect(() => {
    config.current = { enabled, reduceMotion, topClearance, bottomClearance, bottomSafeArea, customDockActive };
    schedule();
  }, [enabled, reduceMotion, topClearance, bottomClearance, bottomSafeArea, customDockActive, keyboardInset, schedule]);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    active.current = true;
    workGate.endDrag();
    appliedInset.current = null;
    setKeyboardInset(null);
    keyboardFrame.current = Keyboard.metrics() ?? undefined;
    setNativeKeyboardVisible(keyboardFrame.current !== undefined);
    const update = (event: KeyboardEvent) => {
      keyboardFrame.current = event.endCoordinates;
      setNativeKeyboardVisible(true);
      schedule();
    };
    const hide = () => { keyboardFrame.current = undefined; typingInput.current = null; setNativeKeyboardVisible(false); schedule(); };
    const subscriptions = Platform.OS === 'ios'
      ? [Keyboard.addListener('keyboardWillShow', update), Keyboard.addListener('keyboardWillChangeFrame', update),
          Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidChangeFrame', update),
          Keyboard.addListener('keyboardWillHide', hide), Keyboard.addListener('keyboardDidHide', hide)]
      : [Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidHide', hide)];
    const dimensions = Dimensions.addEventListener('change', () => {
      keyboardFrame.current = Keyboard.metrics() ?? undefined;
      setNativeKeyboardVisible(keyboardFrame.current !== undefined);
      schedule();
    });
    schedule();
    return () => {
      active.current = false;
      focused.current = null;
      typingInput.current = null;
      revealTarget.current = null;
      keyboardFrame.current = undefined;
      closedAndroidViewport.current = null;
      workGate.endDrag();
      cancel();
      subscriptions.forEach(subscription => subscription.remove());
      dimensions.remove();
    };
  }, [enabled, cancel, schedule, workGate]));

  const focus = useCallback((input: EditorInputHandle) => {
    if (!active.current || !config.current.enabled) return;
    if (focused.current !== input) { typingInput.current = null; revealTarget.current = null; }
    focused.current = input;
    // Also handle switching inputs while the same keyboard stays open.
    const metrics = Keyboard.metrics();
    if (metrics) { keyboardFrame.current = metrics; setNativeKeyboardVisible(true); }
    schedule();
  }, [schedule]);
  const change = useCallback((input: EditorInputHandle, region?: EditorRevealHandle | null) => {
    if (!active.current || !config.current.enabled || focused.current !== input || !input.isFocused()) return;
    const metrics = Keyboard.metrics();
    if (metrics) { keyboardFrame.current = metrics; setNativeKeyboardVisible(true); }
    if (!keyboardFrame.current && !config.current.customDockActive) return;
    if (region !== undefined) revealTarget.current = region;
    typingInput.current = input;
    // Coalesce the native text event with the controlled value/layout update.
    schedule();
  }, [schedule]);
  const blur = useCallback((input: EditorInputHandle) => {
    if (focused.current !== input) return;
    focused.current = null;
    typingInput.current = null;
    revealTarget.current = null;
    schedule();
  }, [schedule]);
  const inputFocus = useMemo(() => ({ focus, change, blur }), [focus, change, blur]);
  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    viewportHeight.current = event.nativeEvent.layout.height;
    schedule();
  }, [schedule]);
  const onContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeight.current = height;
    schedule();
  }, [schedule]);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y;
    const moved = Math.abs(next - offset.current) >= 1;
    offset.current = next;
    const input = typingInput.current;
    // Native scroll adjustments can arrive after the text/layout frame.
    // Recheck the actual position, but a visible field never scrolls again.
    if (moved && input && focused.current === input && input.isFocused() && (keyboardFrame.current || config.current.customDockActive)) schedule();
  }, [schedule]);
  // Do not cancel queued IME show/hide measurement here. Only reveal work
  // yields to manual scrolling, including callbacks that return after drag end.
  // A user's drag (and its momentum) ends typing repair until another edit.
  const onScrollBeginDrag = useCallback(() => { typingInput.current = null; workGate.beginDrag(); }, [workGate]);
  const onScrollEndDrag = useCallback(() => { workGate.endDrag(); }, [workGate]);

  return {
    hostRef, contentRef, scrollRef, inputFocus, keyboardInset: enabled ? keyboardInset : null,
    nativeKeyboardVisible: enabled && nativeKeyboardVisible,
    onHostLayout: schedule, onViewportLayout, onContentSizeChange, onScroll, onScrollBeginDrag, onScrollEndDrag,
  };
}
