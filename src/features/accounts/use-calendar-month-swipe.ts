import { useLayoutEffect, useMemo, useRef } from 'react';
import { I18nManager, PanResponder } from 'react-native';
import { calendarSwipeStep, shouldCaptureCalendarSwipe } from './calendar-month-swipe';
import type { CalendarStep } from './calendar-date-draft';

type MonthSwipe = Readonly<{ enabled: boolean; origin: string; onStep: (step: CalendarStep) => void }>;
type GestureOrigin = { origin: string; rtl: boolean; dx: number; dy: number };

/** Only transient responder state lives here. The controller owns the date and haptics. */
export function useCalendarMonthSwipe(swipe: MonthSwipe) {
  const latest = useRef({ ...swipe, rtl: I18nManager.isRTL });
  const captured = useRef<GestureOrigin | null>(null);
  const active = useRef<GestureOrigin | null>(null);
  useLayoutEffect(() => {
    latest.current = { ...swipe, rtl: I18nManager.isRTL };
  });
  useLayoutEffect(() => () => { captured.current = null; active.current = null; }, []);
  return useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => {
      const current = latest.current;
      if (!current.enabled || !shouldCaptureCalendarSwipe(gesture.dx, gesture.dy, gesture.numberActiveTouches)) return false;
      captured.current = { origin: current.origin, rtl: current.rtl, dx: gesture.dx, dy: gesture.dy };
      return true;
    },
    onPanResponderGrant: (_, gesture) => {
      const start = captured.current;
      captured.current = null;
      active.current = start && latest.current.enabled && latest.current.origin === start.origin && gesture.numberActiveTouches === 1
        ? { ...start, dx: start.dx - gesture.dx, dy: start.dy - gesture.dy } : null;
    },
    onPanResponderMove: (_, gesture) => {
      if (gesture.numberActiveTouches !== 1) active.current = null;
    },
    onPanResponderRelease: (_, gesture) => {
      const start = active.current;
      active.current = null;
      const current = latest.current;
      if (!start || !current.enabled || current.origin !== start.origin || current.rtl !== start.rtl) return;
      const step = calendarSwipeStep(start.dx + gesture.dx, start.dy + gesture.dy, start.rtl);
      if (step !== null) current.onStep(step);
    },
    onPanResponderTerminationRequest: () => true,
    onPanResponderTerminate: () => { captured.current = null; active.current = null; },
  }).panHandlers, []);
}
