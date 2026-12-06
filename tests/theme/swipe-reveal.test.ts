import assert from 'node:assert/strict';
import test from 'node:test';
import { createHapticFeedbackController } from '../../src/platform/haptic-feedback-controller';
import { createSwipeTouchBoundary, createSwipeRevealCoordinator, shouldCaptureSwipe, shouldRevealSwipe, swipeDirection, swipeRevealOffset, SWIPE_ACTION_REVEAL_STOPS, SWIPE_REVEAL } from '../../src/shared/ui/swipe-reveal';

test('horizontal swipe reveals trailing action and never captures ordinary taps or vertical scroll', () => {
  assert.equal(shouldCaptureSwipe(-5, 0, false, false), false);
  assert.equal(shouldCaptureSwipe(-14, 20, false, false), false);
  assert.equal(shouldCaptureSwipe(-20, 0, false, false), true);
  assert.equal(shouldCaptureSwipe(20, 0, false, false), false);
  assert.equal(shouldCaptureSwipe(20, 0, true, false), true);
  assert.equal(shouldCaptureSwipe(20, 0, false, true), true);
  assert.equal(shouldCaptureSwipe(-20, 0, false, true), false);
  assert.equal(swipeDirection(true), 1);
  assert.equal(swipeDirection(false), -1);
});

test('swipe displacement clamps to action width and full swipe only reveals', () => {
  assert.equal(swipeRevealOffset(0, -1000, false), SWIPE_REVEAL.actionWidth);
  assert.equal(swipeRevealOffset(72, 1000, false), 0);
  assert.equal(swipeRevealOffset(0, 40, true), 40);
  assert.equal(shouldRevealSwipe(35), false);
  assert.equal(shouldRevealSwipe(36), true);
});

test('coordinator admits one gesture, keeps one open row and rejects stale releases after cancellation', () => {
  const changes: Array<string | null> = [];
  const group = createSwipeRevealCoordinator<string>(key => changes.push(key));
  assert.equal(group.start('USD'), true);
  assert.equal(group.start('EUR'), false);
  assert.equal(group.finish('USD', true), true);
  assert.equal(group.isOpen('USD'), true);
  assert.equal(group.start('EUR'), true);
  assert.equal(group.isOpen('USD'), false);
  assert.equal(group.finish('EUR', true), true);
  assert.equal(group.isOpen('EUR'), true);
  assert.equal(group.start('EUR'), true);
  group.close();
  assert.equal(group.finish('EUR', true), false);
  assert.equal(group.isDragging(), false);
  assert.equal(group.isOpen('EUR'), false);
  assert.deepEqual(changes, ['USD', null, 'EUR', null]);
});

test('inside touch does not dismiss a row; outside touch and scrolling can close it without consuming the gesture', () => {
  const boundary = createSwipeTouchBoundary();
  const rowTouch = {};
  boundary.markInside(rowTouch);
  assert.equal(boundary.isOutside(rowTouch), false);
  assert.equal(boundary.isOutside({}), true);
  assert.equal(boundary.isOutside(rowTouch), true);
});

test('only an accepted newly opened reveal triggers the existing setting-controlled haptic', async () => {
  let pulses = 0;
  const haptics = createHapticFeedbackController({
    read: async () => false,
    write: async () => {},
    playTap: () => { pulses++; },
  });
  await haptics.hydrate();
  const group = createSwipeRevealCoordinator<string>(() => {}, haptics.tap);
  assert.equal(group.start('USD'), true);
  group.finish('USD', true);
  assert.equal(pulses, 0);
  group.close();
  await haptics.setEnabled(true);
  pulses = 0;
  group.start('USD');
  group.finish('USD', false);
  assert.equal(pulses, 0);
  group.start('USD');
  group.finish('USD', true);
  assert.equal(pulses, 1);
  group.start('USD');
  group.finish('USD', true);
  assert.equal(pulses, 1);
  group.start('EUR');
  assert.equal(group.isOpen('USD'), false);
  group.finish('EUR', true);
  assert.equal(pulses, 2);
  group.start('GBP');
  group.close();
  assert.equal(group.finish('GBP', true), false);
  assert.equal(pulses, 2);
  await haptics.setEnabled(false);
  pulses = 0;
  group.start('GBP');
  group.finish('GBP', true);
  group.close();
  assert.equal(pulses, 0);
});

test('Delete grows from a hidden action to a subdued small partial reveal and then full size', () => {
  const stops = SWIPE_ACTION_REVEAL_STOPS;
  assert.deepEqual(stops[0], { progress: 0, scale: 0, opacity: 0 });
  assert.deepEqual(stops[2], { progress: 2 / 3, scale: 1 / 3, opacity: 0.4 });
  assert.deepEqual(stops[stops.length - 1], { progress: 1, scale: 1, opacity: 1 });
  assert.deepEqual(stops.map(stop => stop.progress * SWIPE_REVEAL.actionWidth), [0, 24, 48, 72]);
  for (let i = 1; i < stops.length; i++) {
    assert.ok(stops[i].progress > stops[i - 1].progress);
    assert.ok(stops[i].scale > stops[i - 1].scale && stops[i].scale <= 1);
    assert.ok(stops[i].opacity > stops[i - 1].opacity && stops[i].opacity <= 1);
  }
});
