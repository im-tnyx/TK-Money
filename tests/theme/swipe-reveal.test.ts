import assert from 'node:assert/strict';
import test from 'node:test';
import { createSwipeRevealCoordinator, shouldCaptureSwipe, shouldRevealSwipe, swipeDirection, swipeRevealOffset, SWIPE_REVEAL } from '../../src/shared/ui/swipe-reveal';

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
