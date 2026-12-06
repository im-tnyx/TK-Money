import { accountFormTokens } from '../../shared/theme/tokens';
import type { CalendarStep } from './calendar-date-draft';

const CAPTURE_DISTANCE = accountFormTokens.date.swipeCaptureDistance;
const COMMIT_DISTANCE = accountFormTokens.touchSize;
const DOMINANCE = 1.5;

export function shouldCaptureCalendarSwipe(dx: number, dy: number, touches: number): boolean {
  return touches === 1 && Number.isFinite(dx) && Number.isFinite(dy) &&
    Math.abs(dx) >= CAPTURE_DISTANCE && Math.abs(dx) > Math.abs(dy) * DOMINANCE;
}

/** A completed horizontal swipe advances exactly one calendar month. */
export function calendarSwipeStep(dx: number, dy: number, rtl: boolean): CalendarStep | null {
  if (!shouldCaptureCalendarSwipe(dx, dy, 1) || Math.abs(dx) < COMMIT_DISTANCE) return null;
  return (rtl ? dx > 0 : dx < 0) ? 1 : -1;
}
