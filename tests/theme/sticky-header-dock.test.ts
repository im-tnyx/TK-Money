import assert from 'node:assert/strict';
import test from 'node:test';
import { createStickyHeaderDockTracker, resolveStickyDockOffset } from '../../src/shared/ui/sticky-header-dock';

test('divider appears exactly at the measured sticky boundary and disappears when scrolling back', () => {
  const transitions: boolean[] = [];
  const tracker = createStickyHeaderDockTracker(docked => transitions.push(docked));
  tracker.setScrollOffset(200);
  assert.deepEqual(transitions, []);
  tracker.setScrollOffset(0);
  tracker.measureLeading(16, 100, 10);
  tracker.setScrollOffset(125.9);
  assert.deepEqual(transitions, []);
  tracker.setScrollOffset(126);
  tracker.setScrollOffset(180);
  tracker.setScrollOffset(126);
  assert.deepEqual(transitions, [true]);
  tracker.setScrollOffset(125.9);
  tracker.setScrollOffset(-12);
  assert.deepEqual(transitions, [true, false]);
  tracker.setScrollOffset(126);
  assert.deepEqual(transitions, [true, false, true]);
});

test('larger Bank cards and re-layout recompute the boundary at the current offset', () => {
  const transitions: boolean[] = [];
  const tracker = createStickyHeaderDockTracker(docked => transitions.push(docked));
  tracker.measureLeading(16, 100, 10);
  tracker.setScrollOffset(130);
  tracker.measureLeading(16, 180, 10);
  assert.deepEqual(transitions, [true, false]);
  tracker.setScrollOffset(205.9);
  tracker.setScrollOffset(206);
  tracker.measureLeading(16, 180, 10);
  assert.deepEqual(transitions, [true, false, true]);
});

test('a restored offset before the first measurement never shows an early divider', () => {
  const transitions: boolean[] = [];
  const tracker = createStickyHeaderDockTracker(docked => transitions.push(docked));
  tracker.setScrollOffset(240);
  assert.deepEqual(transitions, []);
  tracker.measureLeading(16, 180, 10);
  assert.deepEqual(transitions, [true]);
});

test('full-height scene docks below toolbar and recomputes clearance without premature divider', () => {
  const transitions: boolean[] = [];
  const tracker = createStickyHeaderDockTracker(docked => transitions.push(docked), 100);
  assert.equal(tracker.measureLeading(116, 100, 10), 226);
  assert.equal(resolveStickyDockOffset(226, 100), 126);
  tracker.setScrollOffset(125.9);
  assert.deepEqual(transitions, []);
  tracker.setScrollOffset(126);
  assert.deepEqual(transitions, [true]);
  tracker.setTopClearance(80);
  assert.deepEqual(transitions, [true, false]);
  tracker.measureLeading(96, 100, 10);
  assert.deepEqual(transitions, [true, false, true]);
  tracker.setScrollOffset(125);
  assert.deepEqual(transitions, [true, false, true, false]);
  assert.equal(resolveStickyDockOffset(30, 100), 0);
});

test('offset translation keeps the same natural position until docking and then holds at bar clearance', () => {
  const headerY = 226, clearance = 100;
  const dockAt = resolveStickyDockOffset(headerY, clearance);
  for (const offset of [-10, 0, 125, 126, 180, 500]) {
    const translateY = Math.max(0, offset - dockAt);
    assert.equal(headerY - offset + translateY, Math.max(clearance, headerY - offset));
  }
});
