import assert from 'node:assert/strict';
import test from 'node:test';

import { layout, resolveSheetHorizontalPadding, topBar } from '../../src/shared/theme/tokens';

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
