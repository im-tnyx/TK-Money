import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, I18nManager, PanResponder, type LayoutChangeEvent } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { swipeAction } from '../theme/tokens';
import { isSwipeActionArmed, resolveSwipeRelease, shouldCaptureSwipe, swipeActionGeometry, swipeDirection, swipeRevealOffset, swipeRoundWidth, SWIPE_ACTION_REVEAL_STOPS, SWIPE_REVEAL, type SwipeRelease } from './swipe-reveal';

const actionRevealScaleRange = SWIPE_ACTION_REVEAL_STOPS.map(stop => stop.scale);
const actionRevealOpacityRange = SWIPE_ACTION_REVEAL_STOPS.map(stop => stop.opacity);

type SwipeRevealProps = {
  open: boolean;
  disabled: boolean;
  completeActionOnRelease?: boolean;
  actionPending?: boolean;
  onRevealStart: () => boolean;
  onActionThreshold: () => void;
  onRevealEnd: (result: SwipeRelease) => boolean;
};

/** Local geometry and responder lifecycle; row ownership and persistence belong to the list. */
export function useSwipeReveal({ open, disabled, completeActionOnRelease = false, actionPending = false, onRevealStart, onActionThreshold, onRevealEnd }: SwipeRevealProps) {
  const reduceMotion = useReduceMotion();
  const rtl = I18nManager.isRTL;
  const offset = useRef(new Animated.Value(0)).current;
  const [rowWidth, setRowWidth] = useState(0);
  const measuredWidth = useRef(0);
  const dragging = useRef(false);
  const completing = useRef(false);
  const thresholdFraction = completeActionOnRelease ? SWIPE_REVEAL.directActionThresholdFraction : SWIPE_REVEAL.actionThresholdFraction;
  const start = useRef(0);
  const capturedDx = useRef(0);
  const grantDx = useRef(0);
  const currentOffset = useRef(0);
  const latest = useRef({ open, disabled, reduceMotion, rtl, completeActionOnRelease, thresholdFraction, onRevealStart, onActionThreshold, onRevealEnd });
  useLayoutEffect(() => {
    latest.current = { open, disabled, reduceMotion, rtl, completeActionOnRelease, thresholdFraction, onRevealStart, onActionThreshold, onRevealEnd };
  });

  const settle = useCallback((reveal: boolean, immediate = false) => {
    offset.stopAnimation();
    const toValue = reveal ? swipeRoundWidth(measuredWidth.current) : 0;
    if (immediate || latest.current.reduceMotion) { currentOffset.current = toValue; offset.setValue(toValue); }
    // Width is a layout property. Card movement and all action geometry share this JS animation.
    else Animated.timing(offset, { toValue, duration: SWIPE_REVEAL.durationMs, useNativeDriver: false }).start();
  }, [offset]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const rawWidth = event.nativeEvent.layout.width;
    const width = Number.isFinite(rawWidth) && rawWidth >= swipeAction.circleSize * 2 ? rawWidth : 0;
    if (width === measuredWidth.current) return;
    if (dragging.current || completing.current) {
      dragging.current = false;
      completing.current = false;
      latest.current.onRevealEnd('closed');
      settle(false, true);
    }
    measuredWidth.current = width;
    setRowWidth(width);
  }, [settle]);

  useLayoutEffect(() => {
    if (actionPending && rowWidth > 0) {
      // Keep the departing card offscreen until the committed write succeeds or fails.
      completing.current = false;
      dragging.current = false;
      offset.stopAnimation();
      currentOffset.current = rowWidth;
      offset.setValue(rowWidth);
    } else if (disabled || rowWidth === 0) {
      if (dragging.current || completing.current) latest.current.onRevealEnd('closed');
      dragging.current = false;
      completing.current = false;
      settle(false, true);
    } else if (!dragging.current && !completing.current) {
      settle(open);
    }
  }, [actionPending, disabled, open, reduceMotion, rowWidth, rtl, offset, settle]);

  useLayoutEffect(() => {
    const listener = offset.addListener(({ value }) => { currentOffset.current = value; });
    return () => {
      if (dragging.current || completing.current) latest.current.onRevealEnd('closed');
      dragging.current = false;
      completing.current = false;
      offset.stopAnimation();
      offset.removeListener(listener);
    };
  }, [offset]);

  const updateDrag = useCallback((dx: number) => {
    const state = latest.current;
    currentOffset.current = swipeRevealOffset(start.current, dx, state.rtl, measuredWidth.current);
    offset.setValue(currentOffset.current);
    if (isSwipeActionArmed(currentOffset.current, measuredWidth.current, state.thresholdFraction)) state.onActionThreshold();
  }, [offset]);

  const completeAction = useCallback(() => {
    completing.current = true;
    const finish = (finished: boolean) => {
      if (!completing.current) return;
      completing.current = false;
      const state = latest.current;
      if (!finished || state.disabled || measuredWidth.current === 0) {
        state.onRevealEnd('closed');
        settle(false, true);
      } else if (!state.onRevealEnd('action')) {
        settle(false);
      }
    };
    offset.stopAnimation();
    const toValue = measuredWidth.current;
    if (latest.current.reduceMotion) {
      currentOffset.current = toValue;
      offset.setValue(toValue);
      finish(true);
    } else {
      Animated.timing(offset, { toValue, duration: SWIPE_REVEAL.durationMs, useNativeDriver: false }).start(({ finished }) => finish(finished));
    }
  }, [offset, settle]);

  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      const state = latest.current;
      const capture = measuredWidth.current > 0 && !state.disabled && !completing.current && gesture.numberActiveTouches === 1 &&
        shouldCaptureSwipe(gesture.dx, gesture.dy, state.open, state.rtl);
      if (capture) capturedDx.current = gesture.dx;
      return capture;
    },
    onPanResponderGrant: (_, gesture) => {
      const state = latest.current;
      if (state.disabled || completing.current || measuredWidth.current === 0 || !state.onRevealStart()) return;
      dragging.current = true;
      offset.stopAnimation();
      // Preserve movement before the responder grant (PanResponder resets its delta at grant).
      start.current = swipeRevealOffset(currentOffset.current, capturedDx.current, state.rtl, measuredWidth.current);
      grantDx.current = gesture.dx;
      updateDrag(0);
    },
    onPanResponderMove: (_, gesture) => {
      if (dragging.current && !latest.current.disabled) updateDrag(gesture.dx - grantDx.current);
    },
    onPanResponderRelease: (_, gesture) => {
      if (!dragging.current) return;
      dragging.current = false;
      const state = latest.current;
      const distance = swipeRevealOffset(start.current, gesture.dx - grantDx.current, state.rtl, measuredWidth.current);
      const result = state.disabled ? 'closed' : resolveSwipeRelease(distance, measuredWidth.current, state.thresholdFraction);
      if (result === 'action' && state.completeActionOnRelease) {
        state.onActionThreshold();
        completeAction();
        return;
      }
      const accepted = state.onRevealEnd(result);
      settle(accepted && result === 'revealed');
    },
    onPanResponderTerminationRequest: () => true,
    onPanResponderTerminate: () => {
      if (!dragging.current) return;
      dragging.current = false;
      latest.current.onRevealEnd('closed');
      settle(false);
    },
  }), [completeAction, offset, settle, updateDrag]);

  const direction = swipeDirection(rtl);
  const geometry = useMemo(() => swipeActionGeometry(rowWidth, swipeAction.circleSize), [rowWidth]);
  const actionRevealInputRange = useMemo(() => SWIPE_ACTION_REVEAL_STOPS.map(stop => stop.progress * geometry.roundWidth), [geometry.roundWidth]);
  const translation = useMemo(() => Animated.multiply(offset, direction), [offset, direction]);
  const revealWidth = offset;
  const actionAnchorWidth = useMemo(() => offset.interpolate({
    inputRange: geometry.inputRange, outputRange: geometry.anchorRange, extrapolate: 'clamp',
  }), [offset, geometry]);
  const actionPillWidth = useMemo(() => offset.interpolate({
    inputRange: geometry.inputRange, outputRange: geometry.pillRange, extrapolate: 'clamp',
  }), [offset, geometry]);
  const actionScale = useMemo(() => offset.interpolate({
    inputRange: actionRevealInputRange, outputRange: actionRevealScaleRange, extrapolate: 'clamp',
  }), [offset, actionRevealInputRange]);
  const actionOpacity = useMemo(() => offset.interpolate({
    inputRange: actionRevealInputRange, outputRange: actionRevealOpacityRange, extrapolate: 'clamp',
  }), [offset, actionRevealInputRange]);
  return { onLayout, panHandlers: responder.panHandlers, translation, revealWidth, actionAnchorWidth, actionPillWidth, actionScale, actionOpacity };
}
