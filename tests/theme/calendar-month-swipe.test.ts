import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldCaptureCalendarSwipe, calendarSwipeStep, calendarPageOffset, calendarDragOffset, admittedCalendarSwipeStep } from '../../src/features/accounts/calendar-month-swipe';
import { moveCalendarMonth } from '../../src/features/accounts/calendar-date-draft';

test('only deliberate single-touch horizontal swipes capture and commit one month', () => {
  assert.equal(shouldCaptureCalendarSwipe(11, 0, 1), false);
  assert.equal(shouldCaptureCalendarSwipe(12, 0, 1), true);
  assert.equal(shouldCaptureCalendarSwipe(50, 40, 1), false);
  assert.equal(shouldCaptureCalendarSwipe(50, 0, 2), false);
  assert.equal(shouldCaptureCalendarSwipe(NaN, 0, 1), false);
  assert.equal(calendarSwipeStep(43, 0, false), null);
  assert.equal(calendarSwipeStep(44, 30, false), null);
  assert.equal(calendarSwipeStep(0, 100, false), null);
  assert.equal(calendarSwipeStep(-44, 0, false), 1);
  assert.equal(calendarSwipeStep(44, 0, false), -1);
  assert.equal(calendarSwipeStep(-200, 5, false), 1);
  assert.equal(calendarSwipeStep(44, 0, true), 1);
  assert.equal(calendarSwipeStep(-44, 0, true), -1);
});

test('swipe steps use calendar rollover and honor year boundaries', () => {
  const forward = calendarSwipeStep(-60, 0, false)!;
  const backward = calendarSwipeStep(60, 0, false)!;
  assert.deepEqual(moveCalendarMonth({ year: 2026, month: 12 }, 'month', forward), { year: 2027, month: 1 });
  assert.deepEqual(moveCalendarMonth({ year: 2027, month: 1 }, 'month', backward), { year: 2026, month: 12 });
  assert.equal(moveCalendarMonth({ year: 9999, month: 12 }, 'month', forward), null);
  assert.equal(moveCalendarMonth({ year: 1, month: 1 }, 'month', backward), null);
});

test('neighbor pages mirror in RTL and follow the finger by at most one available page', () => {
  assert.equal(calendarPageOffset(-1, 320, false), -320);
  assert.equal(calendarPageOffset(1, 320, false), 320);
  assert.equal(calendarPageOffset(-1, 320, true), 320);
  assert.equal(calendarPageOffset(1, 320, true), -320);
  assert.equal(calendarDragOffset(-100, 320, false, true, true), -100);
  assert.equal(calendarDragOffset(100, 320, false, true, true), 100);
  assert.equal(calendarDragOffset(-500, 320, false, true, true), -320);
  assert.equal(calendarDragOffset(500, 320, true, true, true), 320);
  assert.equal(calendarDragOffset(-100, 320, false, true, false), 0);
  assert.equal(calendarDragOffset(100, 320, true, true, false), 0);
  assert.equal(calendarDragOffset(100, 320, false, false, true), 0);
  assert.equal(calendarDragOffset(-100, 320, true, false, true), 0);
  assert.equal(calendarDragOffset(NaN, 320, false, true, true), 0);
  assert.equal(calendarDragOffset(100, 0, false, true, true), 0);
});

test('incomplete, vertical, and unavailable moves return to the current page', () => {
  assert.equal(admittedCalendarSwipeStep(-43, 0, false, true, true), null);
  assert.equal(admittedCalendarSwipeStep(70, 60, false, true, true), null);
  assert.equal(admittedCalendarSwipeStep(-70, 0, false, true, false), null);
  assert.equal(admittedCalendarSwipeStep(70, 0, true, true, false), null);
  assert.equal(admittedCalendarSwipeStep(-70, 0, false, true, true), 1);
  assert.equal(admittedCalendarSwipeStep(70, 0, false, true, true), -1);
  assert.equal(admittedCalendarSwipeStep(70, 0, true, true, true), 1);
});
