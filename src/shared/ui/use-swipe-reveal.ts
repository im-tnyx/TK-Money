import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { Animated, I18nManager, PanResponder } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { shouldCaptureSwipe, shouldRevealSwipe, swipeDirection, swipeRevealOffset, SWIPE_REVEAL } from './swipe-reveal';

type SwipeRevealProps = {
  open: boolean;
  disabled: boolean;
  onRevealStart: () => boolean;
  onRevealEnd: (reveal: boolean) => boolean;
};

/** Local animation and responder lifecycle; row ownership is controlled by the list. */
export function useSwipeReveal({ open, disabled, onRevealStart, onRevealEnd }: SwipeRevealProps) {
  const reduceMotion = useReduceMotion();
  const rtl = I18nManager.isRTL;
  const offset = useRef(new Animated.Value(0)).current;
  const dragging = useRef(false);
  const start = useRef(0);
  const currentOffset = useRef(0);
  const latest = useRef({ open, disabled, reduceMotion, rtl, onRevealStart, onRevealEnd });
  useLayoutEffect(() => {
    latest.current = { open, disabled, reduceMotion, rtl, onRevealStart, onRevealEnd };
  });

  const settle = useCallback((reveal: boolean, immediate = false) => {
    offset.stopAnimation();
    const toValue = reveal ? SWIPE_REVEAL.actionWidth : 0;
    if (immediate || latest.current.reduceMotion) { currentOffset.current = toValue; offset.setValue(toValue); }
    else Animated.timing(offset, { toValue, duration: SWIPE_REVEAL.durationMs, useNativeDriver: true }).start();
  }, [offset]);

  useLayoutEffect(() => {
    if (disabled) {
      if (dragging.current) latest.current.onRevealEnd(false);
      dragging.current = false;
      settle(false, true);
    } else if (!dragging.current) {
      settle(open);
    }
  }, [disabled, open, reduceMotion, rtl, settle]);

  useLayoutEffect(() => {
    const listener = offset.addListener(({ value }) => { currentOffset.current = value; });
    return () => {
      if (dragging.current) latest.current.onRevealEnd(false);
      dragging.current = false;
      offset.stopAnimation();
      offset.removeListener(listener);
    };
  }, [offset]);

  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      const state = latest.current;
      return !state.disabled && gesture.numberActiveTouches === 1 &&
        shouldCaptureSwipe(gesture.dx, gesture.dy, state.open, state.rtl);
    },
    onPanResponderGrant: (_, gesture) => {
      const state = latest.current;
      if (state.disabled || !state.onRevealStart()) return;
      dragging.current = true;
      offset.stopAnimation();
      start.current = currentOffset.current;
      currentOffset.current = swipeRevealOffset(start.current, gesture.dx, state.rtl);
      offset.setValue(currentOffset.current);
    },
    onPanResponderMove: (_, gesture) => {
      if (dragging.current && !latest.current.disabled) {
        currentOffset.current = swipeRevealOffset(start.current, gesture.dx, latest.current.rtl);
        offset.setValue(currentOffset.current);
      }
    },
    onPanResponderRelease: (_, gesture) => {
      if (!dragging.current) return;
      dragging.current = false;
      const state = latest.current;
      const reveal = !state.disabled && shouldRevealSwipe(swipeRevealOffset(start.current, gesture.dx, state.rtl));
      const accepted = state.onRevealEnd(reveal);
      settle(accepted && reveal);
    },
    onPanResponderTerminationRequest: () => true,
    onPanResponderTerminate: () => {
      if (!dragging.current) return;
      dragging.current = false;
      latest.current.onRevealEnd(false);
      settle(false);
    },
  }), [offset, settle]);

  const direction = swipeDirection(rtl);
  const translation = useMemo(() => Animated.multiply(offset, direction), [offset, direction]);
  // Move only the clipping window with the card edge. Counter-translate its contents
  // so the Delete icon and label stay anchored to the trailing edge of the row.
  const revealMaskTranslation = useMemo(() => Animated.subtract(translation, direction * SWIPE_REVEAL.actionWidth), [translation, direction]);
  const actionAnchorTranslation = useMemo(() => Animated.multiply(revealMaskTranslation, -1), [revealMaskTranslation]);
  const actionScale = useMemo(() => offset.interpolate({
    inputRange: [0, SWIPE_REVEAL.actionWidth], outputRange: [0.55, 1], extrapolate: 'clamp',
  }), [offset]);
  const actionOpacity = useMemo(() => offset.interpolate({
    inputRange: [0, SWIPE_REVEAL.actionWidth], outputRange: [0, 1], extrapolate: 'clamp',
  }), [offset]);
  return { panHandlers: responder.panHandlers, translation, revealMaskTranslation, actionAnchorTranslation, actionScale, actionOpacity };
}
