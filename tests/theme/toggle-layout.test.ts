import assert from 'node:assert/strict';
import test from 'node:test';

import { toggleTokens } from '../../src/shared/theme/tokens';
import { resolveToggleThumbOffset } from '../../src/shared/ui/toggle-layout';

test('shared toggle preserves the approved Haptic Feedback geometry and independent accessible touch slot', () => {
  assert.deepEqual(toggleTokens, { trackWidth: 42, trackHeight: 26, trackRadius: 13,
    inset: 3, thumbSize: 20, thumbRadius: 10, checkSize: 16, touchSize: 44, pressedOpacity: 0.75 });
  assert.equal(toggleTokens.trackHeight, 2 * toggleTokens.inset + toggleTokens.thumbSize);
  assert.equal(toggleTokens.trackRadius * 2, toggleTokens.trackHeight);
  assert.equal(toggleTokens.thumbRadius * 2, toggleTokens.thumbSize);
  assert.ok(toggleTokens.checkSize < toggleTokens.thumbSize);
  assert.ok(toggleTokens.touchSize >= Math.max(toggleTokens.trackWidth, toggleTokens.trackHeight));
});

const left = toggleTokens.inset;
const right = toggleTokens.trackWidth - toggleTokens.inset - toggleTokens.thumbSize;

test('LTR toggle thumb travels from left to right without leaving the track', () => {
  assert.equal(resolveToggleThumbOffset(false, false), 0);
  assert.equal(resolveToggleThumbOffset(true, false), 16);
  assert.equal(left + resolveToggleThumbOffset(false, false), left);
  assert.equal(left + resolveToggleThumbOffset(true, false), right);
});

test('RTL toggle thumb travels from right to left without leaving the track', () => {
  assert.equal(resolveToggleThumbOffset(false, true), 0);
  assert.equal(resolveToggleThumbOffset(true, true), -16);
  assert.equal(right + resolveToggleThumbOffset(false, true), right);
  assert.equal(right + resolveToggleThumbOffset(true, true), left);
});
