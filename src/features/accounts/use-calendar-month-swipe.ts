import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, PanResponder, type LayoutChangeEvent } from 'react-native';
import { accountFormTokens } from '../../shared/theme/tokens';
import { admittedCalendarSwipeStep, calendarDragOffset, calendarPageOffset, shouldCaptureCalendarSwipe } from './calendar-month-swipe';
import type { CalendarStep } from './calendar-date-draft';

type MonthSwipe = Readonly<{
  enabled: boolean; origin: string; reduceMotion: boolean;
  canPrevious: boolean; canNext: boolean; onStep: (step: CalendarStep) => boolean;
}>;
type GestureOrigin = { origin: string; rtl: boolean; dx: number; dy: number };

/** Presentation only: one clipped, native-driven page track. Dates and haptics
 * stay with the controller. No calendar state is changed by dragging.
 */
export function useCalendarMonthSwipe(swipe: MonthSwipe) {
  const rtl = I18nManager.isRTL;
  const latest = useRef({ ...swipe, rtl });
  const captured = useRef<GestureOrigin | null>(null);
  const active = useRef<GestureOrigin | null>(null);
  const sequence = useRef(0);
  const widthRef = useRef(0);
  const busyRef = useRef(false);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [translateX] = useState(() => new Animated.Value(0));

  useLayoutEffect(() => { latest.current = { ...swipe, rtl }; });
  const cancelMotion = useCallback(() => {
    sequence.current++;
    captured.current = null;
    active.current = null;
    translateX.stopAnimation();
    translateX.setValue(0);
    busyRef.current = false;
  }, [translateX]);
  const reset = useCallback(() => {
    cancelMotion();
    setBusy(false);
  }, [cancelMotion]);

  useLayoutEffect(() => { reset(); }, [swipe.origin, swipe.enabled, swipe.reduceMotion, rtl, reset]);
  useLayoutEffect(() => cancelMotion, [cancelMotion]);

  const onViewportLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const next = layout.width;
    if (!Number.isFinite(next) || next <= 0 || next === widthRef.current) return;
    widthRef.current = next;
    reset();
    setWidth(next);
  }, [reset]);

  const lock = useCallback(() => {
    busyRef.current = true;
    setBusy(true);
  }, []);
  const settle = useCallback((step: CalendarStep | null) => {
    const current = latest.current;
    const { origin, rtl: direction } = current;
    const admitted = step !== null && current.enabled &&
      (step === -1 ? current.canPrevious : current.canNext);
    const destination = admitted ? -calendarPageOffset(step, widthRef.current, direction) : 0;
    const ticket = ++sequence.current;
    translateX.stopAnimation();
    lock();
    const complete = (finished: boolean) => {
      if (sequence.current !== ticket) return;
      const now = latest.current;
      if (!finished || !now.enabled || now.origin !== origin || now.rtl !== direction ||
          now.reduceMotion !== current.reduceMotion) { reset(); return; }
      // Hold the incoming page until the controller publishes the new origin.
      if (admitted && now.onStep(step)) return;
      reset();
    };
    if (current.reduceMotion || widthRef.current <= 0) {
      translateX.setValue(destination);
      complete(true);
    } else {
      Animated.timing(translateX, {
        toValue: destination,
        duration: admitted ? accountFormTokens.date.swipeSettleMs : accountFormTokens.date.swipeReturnMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => complete(finished));
    }
  }, [lock, reset, translateX]);

  const navigateMonth = useCallback((step: CalendarStep) => {
    const current = latest.current;
    if (busyRef.current || !current.enabled || !(step === -1 ? current.canPrevious : current.canNext)) return;
    settle(step);
  }, [settle]);

  const panHandlers = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      const current = latest.current;
      if (busyRef.current || !current.enabled || widthRef.current <= 0 ||
          !shouldCaptureCalendarSwipe(gesture.dx, gesture.dy, gesture.numberActiveTouches)) return false;
      captured.current = { origin: current.origin, rtl: current.rtl, dx: gesture.dx, dy: gesture.dy };
      return true;
    },
    onPanResponderGrant: (_, gesture) => {
      const start = captured.current;
      captured.current = null;
      const current = latest.current;
      if (!start || busyRef.current || !current.enabled || current.origin !== start.origin || gesture.numberActiveTouches !== 1) return;
      active.current = { ...start, dx: start.dx - gesture.dx, dy: start.dy - gesture.dy };
      lock();
      if (!current.reduceMotion) translateX.setValue(calendarDragOffset(start.dx, widthRef.current, start.rtl, current.canPrevious, current.canNext));
    },
    onPanResponderMove: (_, gesture) => {
      const start = active.current;
      const current = latest.current;
      if (!start) return;
      if (gesture.numberActiveTouches !== 1 || !current.enabled || current.origin !== start.origin || current.rtl !== start.rtl) {
        active.current = null;
        settle(null);
        return;
      }
      if (!current.reduceMotion) translateX.setValue(calendarDragOffset(start.dx + gesture.dx, widthRef.current, start.rtl, current.canPrevious, current.canNext));
    },
    onPanResponderRelease: (_, gesture) => {
      const start = active.current;
      active.current = null;
      const current = latest.current;
      if (!start) return;
      if (!current.enabled || current.origin !== start.origin || current.rtl !== start.rtl) { reset(); return; }
      const step = admittedCalendarSwipeStep(start.dx + gesture.dx, start.dy + gesture.dy, start.rtl, current.canPrevious, current.canNext);
      settle(step);
    },
    onPanResponderTerminationRequest: () => true,
    onPanResponderTerminate: () => {
      captured.current = null;
      if (active.current) { active.current = null; settle(null); }
    },
  }).panHandlers, [lock, reset, settle, translateX]);

  return { panHandlers, onViewportLayout, translateX, width, busy, navigateMonth,
    previousOffset: calendarPageOffset(-1, width, rtl), nextOffset: calendarPageOffset(1, width, rtl) };
}
