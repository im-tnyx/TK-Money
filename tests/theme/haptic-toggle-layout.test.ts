import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveHapticToggleThumbOffset } from '../../src/features/settings/haptic-toggle-layout';

// Preserve the approved 42 x 26 track, 3 dp inset and 20 dp thumb.
const trackWidth = 42;
const inset = 3;
const thumbWidth = 20;
const left = inset;
const right = trackWidth - inset - thumbWidth;

test('LTR haptic thumb travels from left to right without leaving the track', () => {
  assert.equal(resolveHapticToggleThumbOffset(false, false), 0);
  assert.equal(resolveHapticToggleThumbOffset(true, false), 16);
  assert.equal(left + resolveHapticToggleThumbOffset(false, false), left);
  assert.equal(left + resolveHapticToggleThumbOffset(true, false), right);
});

test('RTL haptic thumb travels from right to left without leaving the track', () => {
  assert.equal(resolveHapticToggleThumbOffset(false, true), 0);
  assert.equal(resolveHapticToggleThumbOffset(true, true), -16);
  assert.equal(right + resolveHapticToggleThumbOffset(false, true), right);
  assert.equal(right + resolveHapticToggleThumbOffset(true, true), left);
});
