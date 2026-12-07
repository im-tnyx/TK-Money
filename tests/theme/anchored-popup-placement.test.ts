import assert from 'node:assert/strict';
import test from 'node:test';
import { popupBounds, resolveAnchoredPopup } from '../../src/shared/ui/anchored-popup-placement';

const frame = { x: 0, y: 24, width: 360, height: 640 };
const bounds = popupBounds(frame, { top: 24, bottom: 20, left: 0, right: 0 }, 8);
const anchor = { x: 304, y: 240, width: 28, height: 28 };
test('popup aligns its trailing corner to the visual trigger with a 4dp gap', () => {
  assert.deepEqual(resolveAnchoredPopup(anchor, frame, bounds, 144, 106, 4, false), { left: 188, top: 248 });
});
test('popup opens above the trigger when there is not enough space below', () => {
  assert.deepEqual(resolveAnchoredPopup({ ...anchor, y: 580 }, frame, bounds, 144, 106, 4, false), { left: 188, top: 446 });
});
test('RTL aligns left edge and bounds clamp narrow screens', () => {
  assert.deepEqual(resolveAnchoredPopup({ ...anchor, x: 28 }, frame, bounds, 144, 106, 4, true), { left: 28, top: 248 });
  assert.equal(resolveAnchoredPopup({ ...anchor, x: 16 }, frame, bounds, 144, 106, 4, false)?.left, 8);
  assert.equal(resolveAnchoredPopup({ ...anchor, x: 332 }, frame, bounds, 144, 106, 4, true)?.left, 208);
});
test('overlay origins, invalid or offscreen anchors and oversized cards are handled', () => {
  assert.deepEqual(resolveAnchoredPopup({ ...anchor, x: 324 }, { ...frame, x: 20 }, bounds, 144, 106, 4, false), { left: 188, top: 248 });
  assert.equal(resolveAnchoredPopup({ ...anchor, height: 0 }, frame, bounds, 144, 106, 4, false), null);
  assert.equal(resolveAnchoredPopup({ ...anchor, y: 900 }, frame, bounds, 144, 106, 4, false), null);
  assert.equal(resolveAnchoredPopup(anchor, frame, bounds, 144, 900, 4, false), null);
});
