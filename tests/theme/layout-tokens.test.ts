import assert from 'node:assert/strict';
import test from 'node:test';

import { layout, resolveSheetHorizontalPadding, settingsRow, topBar } from '../../src/shared/theme/tokens';

test('standard screen, sheet, card and TopBar horizontal gutters stay aligned at 16 dp', () => {
  assert.equal(layout.screenHorizontalPadding, 16);
  assert.equal(layout.sheetHorizontalPadding, layout.screenHorizontalPadding);
  assert.equal(layout.cardHorizontalPadding, layout.screenHorizontalPadding);
  assert.equal(topBar.sidePadding, layout.screenHorizontalPadding);
});

test('sheet content has one gutter per side on a device without horizontal safe-area insets', () => {
  assert.deepEqual(resolveSheetHorizontalPadding({ left: 0, right: 0 }), {
    paddingLeft: 16,
    paddingRight: 16,
  });
});

test('sheet content preserves the full gutter inside asymmetric safe-area insets', () => {
  assert.deepEqual(resolveSheetHorizontalPadding({ left: 44, right: 8 }), {
    paddingLeft: 60,
    paddingRight: 24,
  });
});

test('settings row metrics and TopBar text-action width preserve approved geometry', () => {
  assert.deepEqual(settingsRow, {
    minHeight: 56, paddingVertical: 14, compactPaddingVertical: 10,
    selectionPaddingVertical: 12, columnGap: 12, labelGap: 3, compactLabelGap: 2,
  });
  assert.equal(topBar.textActionSideWidth, 88);
});
