import { accountFormTokens } from '../../shared/theme/tokens';
import type { CalendarStep } from './calendar-date-draft';

const CAPTURE_DISTANCE = accountFormTokens.date.swipeCaptureDistance;
const COMMIT_DISTANCE = accountFormTokens.touchSize;
const DOMINANCE = 1.5;

export function shouldCaptureCalendarSwipe(dx: number, dy: number, touches: number): boolean {
  return touches === 1 && Number.isFinite(dx) && Number.isFinite(dy) &&
    Math.abs(dx) >= CAPTURE_DISTANCE && Math.abs(dx) > Math.abs(dy) * DOMINANCE;
}

/** A completed horizontal swipe advances exactly one page in the active mode. */
export function calendarSwipeStep(dx: number, dy: number, rtl: boolean): CalendarStep | null {
  if (!shouldCaptureCalendarSwipe(dx, dy, 1) || Math.abs(dx) < COMMIT_DISTANCE) return null;
  return (rtl ? dx > 0 : dx < 0) ? 1 : -1;
}

/** Physical page position in a clipped viewport; mirror logical next/previous in RTL. */
export function calendarPageOffset(step: CalendarStep, width: number, rtl: boolean): number {
  if (!Number.isFinite(width) || width <= 0) return 0;
  return step * width * (rtl ? -1 : 1);
}

/** Track the finger, at most one available page in either direction. */
export function calendarDragOffset(dx: number, width: number, rtl: boolean, canPrevious: boolean, canNext: boolean): number {
  if (!Number.isFinite(dx) || !Number.isFinite(width) || width <= 0) return 0;
  const left = rtl ? canPrevious : canNext;
  const right = rtl ? canNext : canPrevious;
  return Math.max(left ? -width : 0, Math.min(right ? width : 0, dx));
}

export function admittedCalendarSwipeStep(dx: number, dy: number, rtl: boolean, canPrevious: boolean, canNext: boolean): CalendarStep | null {
  const step = calendarSwipeStep(dx, dy, rtl);
  return (step === -1 && canPrevious) || (step === 1 && canNext) ? step : null;
}

/** Logical coordinates stay stable across a committed adjacent page. Values are
 * in viewport units, so the grid and measured header labels share one motion. */
export function calendarTrackOffset(index: number, rtl: boolean): number {
  return index === 0 ? 0 : index * (rtl ? -1 : 1);
}

export function calendarTrackFrame(anchor: number, page: number, rtl: boolean) {
  const index = page - anchor;
  return {
    home: calendarTrackOffset(-index, rtl),
    currentOffset: calendarTrackOffset(index, rtl),
    previousOffset: calendarTrackOffset(index - 1, rtl),
    nextOffset: calendarTrackOffset(index + 1, rtl),
  };
}

export function calendarDragPosition(home: number, dx: number, width: number, rtl: boolean, canPrevious: boolean, canNext: boolean): number {
  if (!Number.isFinite(width) || width <= 0) return home;
  return home + calendarDragOffset(dx, width, rtl, canPrevious, canNext) / width;
}

/** A label is stationary over its entire inclusive logical page span. Outside
 * it, the label slides exactly one viewport before being clipped. Ranges are
 * fixed for a label across adjacent commits and mirror with the grid in RTL. */
export function calendarLabelTrackFrame(anchor: number, first: number, last: number, rtl: boolean) {
  const firstHome = calendarTrackOffset(anchor - first, rtl);
  const lastHome = calendarTrackOffset(anchor - last, rtl);
  const low = Math.min(firstHome, lastHome);
  const high = Math.max(firstHome, lastHome);
  return low === high
    ? { inputRange: [low - 1, low, low + 1], outputRange: [-1, 0, 1] }
    : { inputRange: [low - 1, low, high, high + 1], outputRange: [-1, 0, 0, 1] };
}
