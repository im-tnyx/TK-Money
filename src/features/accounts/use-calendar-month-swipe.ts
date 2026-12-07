import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, I18nManager, PanResponder, type LayoutChangeEvent } from 'react-native';
import { accountFormTokens } from '../../shared/theme/tokens';
import { admittedCalendarSwipeStep, calendarDragPosition, calendarPageOffset, calendarTrackFrame, calendarLabelTrackFrame, shouldCaptureCalendarSwipe } from './calendar-month-swipe';
import type { CalendarStep } from './calendar-date-draft';

type PageSwipe = Readonly<{
  enabled: boolean; origin: string; trackKey: string; page: number; reduceMotion: boolean;
  canPrevious: boolean; canNext: boolean; onStep: (step: CalendarStep) => boolean;
}>;
type GestureOrigin = { origin: string; rtl: boolean; dx: number; dy: number };

/** Presentation only: a normalized native-driven track shared by the grid and
 * header labels. The keyed owner remounts only on picker/mode replacement.
 * Neighbor pages keep their positions and keys when the controller commits.
 */
export function useCalendarPageSwipe(swipe: PageSwipe) {
  const rtl = I18nManager.isRTL;
  const [anchor] = useState(swipe.page);
  const frame = calendarTrackFrame(anchor, swipe.page, rtl);
  const latest = useRef({ ...swipe, rtl, home: frame.home });
  const captured = useRef<GestureOrigin | null>(null);
  const active = useRef<GestureOrigin | null>(null);
  const sequence = useRef(0);
  const widthRef = useRef(0);
  const busyRef = useRef(false);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState(false);
  const [position] = useState(() => new Animated.Value(0));

  useLayoutEffect(() => { latest.current = { ...swipe, rtl, home: frame.home }; });
  const cancelMotion = useCallback(() => {
    sequence.current++;
    captured.current = null;
    active.current = null;
    position.stopAnimation();
    // A successful adjacent commit is already at this coordinate. Do not
    // rebase the track to zero and briefly expose a different page.
    position.setValue(latest.current.home);
    busyRef.current = false;
  }, [position]);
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
    const destination = current.home - (admitted ? calendarPageOffset(step, 1, direction) : 0);
    const ticket = ++sequence.current;
    position.stopAnimation();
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
      complete(true);
    } else {
      Animated.timing(position, {
        toValue: destination,
        duration: admitted ? accountFormTokens.date.swipeSettleMs : accountFormTokens.date.swipeReturnMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => complete(finished));
    }
  }, [lock, reset, position]);

  const navigatePage = useCallback((step: CalendarStep) => {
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
      if (!current.reduceMotion) position.setValue(calendarDragPosition(current.home, start.dx, widthRef.current, start.rtl, current.canPrevious, current.canNext));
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
      if (!current.reduceMotion) position.setValue(calendarDragPosition(current.home, start.dx + gesture.dx, widthRef.current, start.rtl, current.canPrevious, current.canNext));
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
  }).panHandlers, [lock, reset, settle, position]);

  return { panHandlers, onViewportLayout, position, width, busy, navigatePage, page: swipe.page, anchor, rtl, ...frame };
}

/** One animated source, scaled to the actual width of each clipped viewport. */
export function useCalendarTrackTranslation(position: Animated.Value, width: number) {
  return useMemo(() => Animated.multiply(position, width), [position, width]);
}

/** Use the same native-driven position, with a stable stationary span for
 * each distinct header label. Do not move a repeated value or rebase it on
 * every month commit; an incoming year remains mounted at the center. */
export function useCalendarLabelTranslation(position: Animated.Value, width: number, anchor: number, rtl: boolean, span: readonly [number, number] | null) {
  const first = span?.[0];
  const last = span?.[1];
  return useMemo(() => {
    if (first === undefined || last === undefined || width <= 0) return 0;
    const frame = calendarLabelTrackFrame(anchor, first, last, rtl);
    return Animated.multiply(position.interpolate({ ...frame, extrapolate: 'clamp' }), width);
  }, [position, width, anchor, rtl, first, last]);
}

export function useCalendarLabelLayout() {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (Number.isFinite(layout.width) && layout.width > 0) setWidth(layout.width);
  }, []);
  return { width, onLayout };
}
