import assert from 'node:assert/strict';
import test from 'node:test';
import { opacity, size } from '../../src/shared/theme/primitives';
import { selectionRowTokens, settingsRow, layout } from '../../src/shared/theme/tokens';

test('SelectionRow keeps existing geometry, compact rhythm and separate press feedback', () => {
  assert.equal(settingsRow.minHeight, 56);
  assert.equal(layout.cardHorizontalPadding, 16);
  assert.equal(settingsRow.paddingVertical, 14);
  assert.equal(settingsRow.compactPaddingVertical, 10);
  assert.equal(settingsRow.columnGap, 12);
  assert.deepEqual(selectionRowTokens, { chevronSize: 7, chevronStroke: 1.5, symbolWidth: 22, dimOpacity: 0.65, pressedOpacity: 0.75 });
  assert.equal(selectionRowTokens.chevronSize, size.dp7);
  assert.equal(selectionRowTokens.chevronStroke, size.dp1_5);
  assert.equal(selectionRowTokens.symbolWidth, size.dp22);
  assert.equal(selectionRowTokens.dimOpacity, opacity.opacity65);
  assert.equal(selectionRowTokens.pressedOpacity, opacity.opacity75);
});
