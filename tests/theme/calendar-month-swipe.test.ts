import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldCaptureCalendarSwipe, calendarSwipeStep, calendarPageOffset, calendarDragOffset, admittedCalendarSwipeStep, calendarTrackFrame, calendarDragPosition, calendarLabelTrackFrame } from '../../src/features/accounts/calendar-month-swipe';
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

test('settled neighbor keeps the same keyed coordinate when it becomes the current page, in either direction', () => {
  for (const rtl of [false, true]) {
    for (const step of [-1, 1] as const) {
      const before = calendarTrackFrame(120, 123, rtl);
      const after = calendarTrackFrame(120, 123 + step, rtl);
      const incoming = step === -1 ? before.previousOffset : before.nextOffset;
      const destination = before.home - calendarPageOffset(step, 1, rtl);
      assert.equal(incoming, after.currentOffset);
      assert.equal(destination, after.home);
      assert.equal(destination + incoming, 0);
      assert.equal(after.home + after.currentOffset, 0);
      for (const width of [320, 56]) {
        const midway = calendarDragPosition(before.home, -calendarPageOffset(step, width / 2, rtl), width, rtl, true, true);
        assert.equal((midway + before.currentOffset) * width, -calendarPageOffset(step, width / 2, rtl));
        assert.equal((midway + incoming) * width, calendarPageOffset(step, width / 2, rtl));
      }
    }
  }
});

test('normalized track preserves cancellation, unavailable direction and invalid viewport handling', () => {
  const home = calendarTrackFrame(100, 102, false).home;
  assert.equal(calendarDragPosition(home, 0, 320, false, true, true), home);
  assert.equal(calendarDragPosition(home, -160, 320, false, true, false), home);
  assert.equal(calendarDragPosition(home, 160, 320, false, false, true), home);
  assert.equal(calendarDragPosition(home, -500, 320, false, true, true), home - 1);
  assert.equal(calendarDragPosition(home, -160, 0, false, true, true), home);
});

function labelPosition(frame: ReturnType<typeof calendarLabelTrackFrame>, position: number) {
  const { inputRange, outputRange } = frame;
  if (position <= inputRange[0]!) return outputRange[0];
  if (position >= inputRange.at(-1)!) return outputRange.at(-1);
  const upper = inputRange.findIndex(value => value >= position);
  const lower = upper - 1;
  const fraction = (position - inputRange[lower]!) / (inputRange[upper]! - inputRange[lower]!);
  return outputRange[lower]! + fraction * (outputRange[upper]! - outputRange[lower]!);
}

test('year label stays centered through every same-year swipe, including Jan to Feb and Dec to Nov', () => {
  const first = 240;
  const last = first + 11;
  for (const rtl of [false, true]) {
    const frame = calendarLabelTrackFrame(first + 5, first, last, rtl);
    for (let page = first; page <= last; page++) {
      for (const step of [-1, 1] as const) {
        if (page + step < first || page + step > last) continue;
        const home = calendarTrackFrame(first + 5, page, rtl).home;
        for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
          const position = home - calendarPageOffset(step, 1, rtl) * fraction;
          assert.equal(labelPosition(frame, position), 0);
        }
      }
    }
  }
});

test('December/January rollover slides distinct year labels together and reverses without a jump', () => {
  for (const rtl of [false, true]) {
    for (const step of [-1, 1] as const) {
      const page = step === 1 ? 251 : 252;
      const anchor = 245;
      const oldFrame = calendarLabelTrackFrame(anchor, step === 1 ? 240 : 252, step === 1 ? 251 : 263, rtl);
      const incomingFrame = calendarLabelTrackFrame(anchor, step === 1 ? 252 : 240, step === 1 ? 263 : 251, rtl);
      const home = calendarTrackFrame(anchor, page, rtl).home;
      const delta = -calendarPageOffset(step, 1, rtl);
      for (const fraction of [0, 0.25, 0.5, 0.75, 1, 0.5, 0]) {
        const position = home + delta * fraction;
        assert.equal(labelPosition(oldFrame, position), delta * fraction || 0);
        assert.equal(labelPosition(incomingFrame, position), -delta * (1 - fraction) || 0);
      }
      const committed = calendarTrackFrame(anchor, page + step, rtl).home;
      assert.equal(labelPosition(incomingFrame, committed), 0);
      assert.equal(labelPosition(oldFrame, committed), delta);
    }
  }
});

test('single-page month/year header spans preserve normal slide direction and strictly ordered interpolation', () => {
  for (const rtl of [false, true]) {
    const frame = calendarLabelTrackFrame(10, 12, 12, rtl);
    const home = calendarTrackFrame(10, 12, rtl).home;
    assert.equal(frame.inputRange.length, 3);
    assert.ok(frame.inputRange[0]! < frame.inputRange[1]! && frame.inputRange[1]! < frame.inputRange[2]!);
    assert.equal(labelPosition(frame, home), 0);
    assert.equal(labelPosition(frame, home + 0.5), 0.5);
    assert.equal(labelPosition(frame, home - 0.5), -0.5);
  }
});
