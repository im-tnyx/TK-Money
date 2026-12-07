import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type TextInput, type View, type LayoutChangeEvent } from 'react-native';

import { resolveEditorKeyboardInset, resolveEditorKeyboardTop, resolveFocusedScrollOffset } from './keyboard-viewport-policy';

type EditorKeyboardOptions = {
  enabled: boolean;
  reduceMotion: boolean;
  topClearance: number;
  bottomClearance: number;
};

function keyboardTopFor(frame?: KeyboardEvent['endCoordinates']) {
  return resolveEditorKeyboardTop(Platform.OS, Dimensions.get('screen'), frame);
}

/** Route-local keyboard viewport and focus reveal. The outer host is measured
 * independently of its own inset; only residual overlap is removed. */
export function useEditorKeyboard(options: EditorKeyboardOptions) {
  const hostRef = useRef<View>(null);
  const contentRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const focused = useRef<TextInput | null>(null);
  const keyboardTop = useRef<number | null>(null);
  const active = useRef(false);
  const dragging = useRef(false);
  const pendingFrame = useRef<number | null>(null);
  const generation = useRef(0);
  const viewportHeight = useRef(0);
  const contentHeight = useRef(0);
  const offset = useRef(0);
  const config = useRef(options);
  const appliedInset = useRef<number | null>(null);
  const [keyboardInset, setKeyboardInset] = useState<number | null>(null);

  const cancel = useCallback(() => {
    generation.current += 1;
    if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
    pendingFrame.current = null;
  }, []);

  const schedule = useCallback(() => {
    cancel();
    if (!active.current || !config.current.enabled) return;
    const request = generation.current;
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = null;
      const host = hostRef.current;
      if (!host) return;
      const input = focused.current;
      const current = () => active.current && config.current.enabled &&
        generation.current === request && hostRef.current === host;
      const ownsFocus = () => input !== null && focused.current === input && input.isFocused();

      // Both supported edge-to-edge editor hosts and native keyboard metrics
      // report window/screen geometry. Verify OEM coordinate behavior on device.
      host.measureInWindow((_x, y, _width, height) => {
        if (!current()) return;
        const nextInset = resolveEditorKeyboardInset(y, height, ownsFocus() ? keyboardTop.current : null);
        if (nextInset !== appliedInset.current) {
          appliedInset.current = nextInset;
          setKeyboardInset(nextInset);
          // Re-measure after the committed inset and native layout, not against
          // the old viewport or an assumed full keyboard height.
          return;
        }
        const content = contentRef.current;
        const scroll = scrollRef.current;
        if (!input || !ownsFocus() || !content || !scroll || dragging.current) return;
        input.measureLayout(content, (_left, fieldTop, _fieldWidth, fieldHeight) => {
          if (!current() || !ownsFocus() || dragging.current ||
              contentRef.current !== content || scrollRef.current !== scroll) return;
          const { topClearance, bottomClearance, reduceMotion } = config.current;
          const target = resolveFocusedScrollOffset({
            offset: offset.current, viewportHeight: viewportHeight.current,
            contentHeight: contentHeight.current, fieldTop, fieldHeight, topClearance, bottomClearance,
          });
          if (target !== null) scroll.scrollTo({ y: target, animated: !reduceMotion });
        }, () => { /* A detached/replaced native input cannot scroll this editor. */ });
      });
    });
  }, [cancel]);

  const { enabled, reduceMotion, topClearance, bottomClearance } = options;
  useLayoutEffect(() => {
    config.current = { enabled, reduceMotion, topClearance, bottomClearance };
    schedule();
  }, [enabled, reduceMotion, topClearance, bottomClearance, keyboardInset, schedule]);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    active.current = true;
    dragging.current = false;
    appliedInset.current = null;
    setKeyboardInset(null);
    keyboardTop.current = keyboardTopFor(Keyboard.metrics());
    const update = (event: KeyboardEvent) => {
      keyboardTop.current = keyboardTopFor(event.endCoordinates);
      schedule();
    };
    const hide = () => { keyboardTop.current = null; schedule(); };
    const subscriptions = Platform.OS === 'ios'
      ? [Keyboard.addListener('keyboardWillShow', update), Keyboard.addListener('keyboardWillChangeFrame', update),
          Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidChangeFrame', update),
          Keyboard.addListener('keyboardWillHide', hide), Keyboard.addListener('keyboardDidHide', hide)]
      : [Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidHide', hide)];
    const dimensions = Dimensions.addEventListener('change', () => {
      keyboardTop.current = keyboardTopFor(Keyboard.metrics());
      schedule();
    });
    schedule();
    return () => {
      active.current = false;
      focused.current = null;
      keyboardTop.current = null;
      dragging.current = false;
      cancel();
      subscriptions.forEach(subscription => subscription.remove());
      dimensions.remove();
    };
  }, [enabled, cancel, schedule]));

  const focus = useCallback((input: TextInput) => {
    if (!active.current || !config.current.enabled) return;
    focused.current = input;
    // Also handle switching inputs while the same keyboard stays open.
    const metrics = Keyboard.metrics();
    if (metrics) keyboardTop.current = keyboardTopFor(metrics);
    schedule();
  }, [schedule]);
  const blur = useCallback((input: TextInput) => {
    if (focused.current !== input) return;
    focused.current = null;
    schedule();
  }, [schedule]);
  const inputFocus = useMemo(() => ({ focus, blur }), [focus, blur]);
  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    viewportHeight.current = event.nativeEvent.layout.height;
    schedule();
  }, [schedule]);
  const onContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeight.current = height;
    schedule();
  }, [schedule]);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);
  const onScrollBeginDrag = useCallback(() => { dragging.current = true; cancel(); }, [cancel]);
  const onScrollEndDrag = useCallback(() => { dragging.current = false; }, []);

  return {
    hostRef, contentRef, scrollRef, inputFocus, keyboardInset: enabled ? keyboardInset : null,
    onHostLayout: schedule, onViewportLayout, onContentSizeChange, onScroll, onScrollBeginDrag, onScrollEndDrag,
  };
}
