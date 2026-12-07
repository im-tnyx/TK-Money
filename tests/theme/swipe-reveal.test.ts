import assert from 'node:assert/strict';
import test from 'node:test';
import { createHapticFeedbackController } from '../../src/platform/haptic-feedback-controller';
import { createSwipeTouchBoundary, createSwipeRevealCoordinator, isSwipeActionArmed, resolveSwipeRelease, shouldCaptureSwipe, swipeActionGeometry, swipeDirection, swipeRevealOffset, swipeRoundWidth, SWIPE_ACTION_REVEAL_STOPS, SWIPE_REVEAL } from '../../src/shared/ui/swipe-reveal';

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

test('full-width displacement, measured 60% threshold and short-swipe round settlement', () => {
  for (const width of [72, 120, 280, 360, 500]) {
    const threshold = width * 0.6;
    assert.equal(swipeRevealOffset(0, -1000, false, width), width);
    assert.equal(swipeRevealOffset(0, 1000, true, width), width);
    assert.equal(swipeRevealOffset(swipeRoundWidth(width), 1000, false, width), 0);
    assert.equal(resolveSwipeRelease(0, width), 'closed');
    assert.equal(resolveSwipeRelease(12, width), 'revealed');
    assert.equal(resolveSwipeRelease(threshold, width), 'revealed');
    assert.equal(isSwipeActionArmed(threshold, width), false);
    assert.equal(resolveSwipeRelease(threshold + 0.01, width), 'action');
    assert.equal(isSwipeActionArmed(threshold + 0.01, width), true);
    assert.equal(resolveSwipeRelease(width, width), 'action');
    assert.ok(swipeRoundWidth(width) <= threshold);
  }
  assert.equal(swipeRevealOffset(0, 40, true, 320), 40);
  assert.equal(swipeRevealOffset(48, -160, false, 320), 208);
  assert.equal(resolveSwipeRelease(100, 0), 'closed');
  assert.equal(resolveSwipeRelease(NaN, 320), 'closed');
  assert.equal(swipeRevealOffset(0, NaN, false, 320), 0);
  assert.equal(isSwipeActionArmed(100, Infinity), false);
});

test('stretch interpolates to full card width and reverses to a true circle at the resting reveal', () => {
  for (const width of [72, 120, 280, 360, 500]) {
    const geometry = swipeActionGeometry(width, 36);
    const round = Math.min(48, width * 0.6);
    assert.equal(geometry.roundWidth, round);
    assert.deepEqual(geometry.inputRange, [0, round, width]);
    assert.deepEqual(geometry.anchorRange, [round, round, width]);
    assert.deepEqual(geometry.pillRange, [36, 36, width]);
    assert.ok(geometry.inputRange[1] > 0 && geometry.inputRange[2] > geometry.inputRange[1]);
  }
});

test('coordinator admits one gesture, keeps one open row and rejects stale releases after cancellation', () => {
  const changes: Array<string | null> = [];
  const group = createSwipeRevealCoordinator<string>(key => changes.push(key));
  assert.equal(group.start('USD'), true);
  assert.equal(group.start('EUR'), false);
  assert.equal(group.finish('USD', 'revealed'), true);
  assert.equal(group.isOpen('USD'), true);
  assert.equal(group.start('EUR'), true);
  assert.equal(group.isOpen('USD'), false);
  assert.equal(group.finish('EUR', 'revealed'), true);
  assert.equal(group.isOpen('EUR'), true);
  assert.equal(group.start('EUR'), true);
  group.close();
  assert.equal(group.finish('EUR', 'revealed'), false);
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
  group.finish('USD', 'revealed');
  assert.equal(pulses, 0);
  group.close();
  await haptics.setEnabled(true);
  pulses = 0;
  group.start('USD');
  group.finish('USD', 'closed');
  assert.equal(pulses, 0);
  group.start('USD');
  group.finish('USD', 'revealed');
  assert.equal(pulses, 1);
  group.start('USD');
  group.finish('USD', 'revealed');
  assert.equal(pulses, 1);
  group.start('EUR');
  assert.equal(group.isOpen('USD'), false);
  group.finish('EUR', 'revealed');
  assert.equal(pulses, 2);
  group.start('GBP');
  group.close();
  assert.equal(group.finish('GBP', 'revealed'), false);
  assert.equal(pulses, 2);
  await haptics.setEnabled(false);
  pulses = 0;
  group.start('GBP');
  group.finish('GBP', 'revealed');
  group.close();
  assert.equal(pulses, 0);
});

test('Delete grows from a hidden action to a subdued small partial reveal and then full size', () => {
  const stops = SWIPE_ACTION_REVEAL_STOPS;
  assert.deepEqual(stops[0], { progress: 0, scale: 0, opacity: 0 });
  assert.deepEqual(stops[2], { progress: 2 / 3, scale: 1 / 3, opacity: 0.4 });
  assert.deepEqual(stops[stops.length - 1], { progress: 1, scale: 1, opacity: 1 });
  assert.deepEqual(stops.map(stop => stop.progress * SWIPE_REVEAL.actionWidth), [0, 16, 32, 48]);
  for (let i = 1; i < stops.length; i++) {
    assert.ok(stops[i].progress > stops[i - 1].progress);
    assert.ok(stops[i].scale > stops[i - 1].scale && stops[i].scale <= 1);
    assert.ok(stops[i].opacity > stops[i - 1].opacity && stops[i].opacity <= 1);
  }
});

test('threshold feedback is emitted once per gesture; retreat, cancellation and stale release cannot request action', async () => {
  let pulses = 0;
  const haptics = createHapticFeedbackController({
    read: async () => true,
    write: async () => {},
    playTap: () => { pulses++; },
  });
  await haptics.hydrate();
  const group = createSwipeRevealCoordinator<string>(() => {}, haptics.tap);
  group.start('USD');
  assert.equal(group.arm('EUR'), false);
  assert.equal(group.arm('USD'), true);
  assert.equal(group.arm('USD'), false);
  assert.equal(pulses, 1);
  assert.equal(group.finish('USD', resolveSwipeRelease(192, 320)), true);
  assert.equal(group.isOpen('USD'), true);
  assert.equal(pulses, 1);
  group.start('USD');
  assert.equal(group.arm('USD'), true);
  assert.equal(group.finish('USD', 'action'), true);
  assert.equal(group.isOpen('USD'), false);
  assert.equal(group.finish('USD', 'action'), false);
  assert.equal(pulses, 2);
  group.start('EUR');
  group.arm('EUR');
  group.close();
  assert.equal(group.finish('EUR', 'action'), false);
  assert.equal(pulses, 3);
  group.start('GBP');
  assert.equal(group.finish('GBP', 'action'), true);
  assert.equal(pulses, 4); // release may cross the threshold without a final move event
  await haptics.setEnabled(false);
  pulses = 0;
  group.start('USD');
  group.arm('USD');
  group.finish('USD', 'action');
  assert.equal(pulses, 0);
});

test('compact resting reveal leaves 12 dp clearance and a 48 dp action target on normal layouts', () => {
  const geometry = swipeActionGeometry(320, 36);
  assert.equal(geometry.roundWidth, 48);
  assert.equal(geometry.anchorRange[1] - geometry.pillRange[1], 12);
  assert.equal(geometry.pillRange[2], 320);
  assert.equal(resolveSwipeRelease(160, 320), 'revealed');
  assert.equal(resolveSwipeRelease(192, 320), 'revealed');
  assert.equal(resolveSwipeRelease(193, 320), 'action');
});

test('direct Sub Currency action requires strictly over 70 percent; default confirmation stays at 60', () => {
  const threshold = SWIPE_REVEAL.directActionThresholdFraction;
  for (const width of [72, 120, 280, 320, 500]) {
    const boundary = width * threshold;
    assert.equal(isSwipeActionArmed(boundary, width, threshold), false);
    assert.equal(resolveSwipeRelease(boundary, width, threshold), 'revealed');
    assert.equal(resolveSwipeRelease(boundary + 0.01, width, threshold), 'action');
    assert.equal(resolveSwipeRelease(width, width, threshold), 'action');
    assert.equal(resolveSwipeRelease(width * 0.65, width), 'action');
    assert.equal(resolveSwipeRelease(width * 0.65, width, threshold), 'revealed');
    assert.equal(resolveSwipeRelease(swipeRevealOffset(0, width, true, width), width, threshold), 'action');
  }
  const group = createSwipeRevealCoordinator<string>(() => {});
  assert.equal(group.start('USD'), true);
  group.arm('USD');
  assert.equal(group.finish('USD', resolveSwipeRelease(220, 320, threshold)), true);
  assert.equal(group.isOpen('USD'), true); // retreat after arming
  assert.equal(group.start('USD'), true);
  group.close();
  assert.equal(group.finish('USD', 'action'), false); // delayed completion after cancellation
});
