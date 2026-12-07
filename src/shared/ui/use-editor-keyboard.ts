import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View, type LayoutChangeEvent } from 'react-native';

import type { EditorInputHandle } from './editor-input-focus';
import { resolveAndroidEditorKeyboardTop, resolveAndroidEditorViewportHeight, resolveEditorKeyboardInset, resolveEditorKeyboardTop, resolveFocusedScrollOffset } from './keyboard-viewport-policy';

type EditorKeyboardOptions = {
  enabled: boolean;
  reduceMotion: boolean;
  topClearance: number;
  bottomClearance: number;
  bottomSafeArea: number;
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
  const keyboardFrame = useRef<KeyboardEvent['endCoordinates'] | undefined>(undefined);
  const closedAndroidViewport = useRef<AndroidViewportBaseline | null>(null);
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

      host.measureInWindow((_x, y, _width, height) => {
        if (!current()) return;
        const screen = Dimensions.get('screen');
        const frame = keyboardFrame.current;
        const reportedTop = resolveEditorKeyboardTop(Platform.OS, screen, frame);
        let keyboardTop = ownsFocus() ? reportedTop : null;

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
        if (!input || !ownsFocus() || !content || !scroll || dragging.current) return;
        input.measureLayout(content, (_left, fieldTop, _fieldWidth, fieldHeight) => {
          if (!current() || !ownsFocus() || dragging.current ||
              contentRef.current !== content || scrollRef.current !== scroll) return;
          const { topClearance, bottomClearance, bottomSafeArea, reduceMotion } = config.current;
          const visibleHeight = Platform.OS === 'android'
            ? resolveAndroidEditorViewportHeight(viewportHeight.current, height, nextInset ?? bottomSafeArea)
            : viewportHeight.current;
          const target = resolveFocusedScrollOffset({
            offset: offset.current, viewportHeight: visibleHeight,
            contentHeight: contentHeight.current, fieldTop, fieldHeight, topClearance, bottomClearance,
          });
          if (target !== null) scroll.scrollTo({ y: target, animated: !reduceMotion });
        }, () => { /* A detached/replaced native input cannot scroll this editor. */ });
      });
    });
  }, [cancel]);

  const { enabled, reduceMotion, topClearance, bottomClearance, bottomSafeArea } = options;
  useLayoutEffect(() => {
    config.current = { enabled, reduceMotion, topClearance, bottomClearance, bottomSafeArea };
    schedule();
  }, [enabled, reduceMotion, topClearance, bottomClearance, bottomSafeArea, keyboardInset, schedule]);

  useFocusEffect(useCallback(() => {
    if (!enabled) return;
    active.current = true;
    dragging.current = false;
    appliedInset.current = null;
    setKeyboardInset(null);
    keyboardFrame.current = Keyboard.metrics() ?? undefined;
    const update = (event: KeyboardEvent) => {
      keyboardFrame.current = event.endCoordinates;
      schedule();
    };
    const hide = () => { keyboardFrame.current = undefined; schedule(); };
    const subscriptions = Platform.OS === 'ios'
      ? [Keyboard.addListener('keyboardWillShow', update), Keyboard.addListener('keyboardWillChangeFrame', update),
          Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidChangeFrame', update),
          Keyboard.addListener('keyboardWillHide', hide), Keyboard.addListener('keyboardDidHide', hide)]
      : [Keyboard.addListener('keyboardDidShow', update), Keyboard.addListener('keyboardDidHide', hide)];
    const dimensions = Dimensions.addEventListener('change', () => {
      keyboardFrame.current = Keyboard.metrics() ?? undefined;
      schedule();
    });
    schedule();
    return () => {
      active.current = false;
      focused.current = null;
      keyboardFrame.current = undefined;
      closedAndroidViewport.current = null;
      dragging.current = false;
      cancel();
      subscriptions.forEach(subscription => subscription.remove());
      dimensions.remove();
    };
  }, [enabled, cancel, schedule]));

  const focus = useCallback((input: EditorInputHandle) => {
    if (!active.current || !config.current.enabled) return;
    focused.current = input;
    // Also handle switching inputs while the same keyboard stays open.
    const metrics = Keyboard.metrics();
    if (metrics) keyboardFrame.current = metrics;
    schedule();
  }, [schedule]);
  const blur = useCallback((input: EditorInputHandle) => {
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
