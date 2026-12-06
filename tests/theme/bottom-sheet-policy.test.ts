import assert from 'node:assert/strict';
import test from 'node:test';

import { cardTokens, inputTokens, settingsRow, sheetTokens } from '../../src/shared/theme/tokens';
import { dispatchSheetDismissal, isSheetDismissBlocked, resolveBottomSheetInsets } from '../../src/shared/ui/bottom-sheet-policy';

test('sheet tokens preserve established geometry and share the 24dp card/input radius', () => {
  assert.equal(sheetTokens.radius, 24);
  assert.equal(sheetTokens.radius, cardTokens.radius);
  assert.equal(sheetTokens.radius, inputTokens.outline.borderRadius);
  assert.equal(sheetTokens.radius, inputTokens.softOutline.borderRadius);
  assert.equal(sheetTokens.maxHeight, '85%');
  assert.equal(sheetTokens.topClearance, 16);
  assert.equal(sheetTokens.minimumBottomInset, 20);
  assert.equal(sheetTokens.headerMinHeight, settingsRow.minHeight);
  assert.deepEqual(sheetTokens.headerGaps, { compact: 12, standard: 16 });
  assert.deepEqual(sheetTokens.contentGaps, { none: 0, standard: 8, roomy: 12 });
  assert.equal(sheetTokens.actionMinSize, 48);
  assert.equal(sheetTokens.contentBottomPadding, 8);
  assert.equal(sheetTokens.pressedOpacity, 0.65);
});

test('bottom sheet adds one horizontal gutter inside safe areas and retains bottom minimum', () => {
  assert.deepEqual(resolveBottomSheetInsets({ top: 0, bottom: 0, left: 0, right: 0 }), {
    marginTop: 16, paddingLeft: 16, paddingRight: 16, paddingBottom: 20,
  });
  assert.deepEqual(resolveBottomSheetInsets({ top: 47, bottom: 34, left: 44, right: 8 }), {
    marginTop: 63, paddingLeft: 60, paddingRight: 24, paddingBottom: 34,
  });
});

test('hidden or saving sheets never dispatch a dismiss callback', () => {
  let calls = 0;
  const dismiss = () => { calls++; };
  for (const [visible, saving] of [[false, false], [false, true], [true, true]] as const) {
    assert.equal(isSheetDismissBlocked(visible, saving), true);
    dispatchSheetDismissal(visible, saving, dismiss);
  }
  assert.equal(calls, 0);
  assert.equal(isSheetDismissBlocked(true, false), false);
  dispatchSheetDismissal(true, false, dismiss);
  assert.equal(calls, 1);
  dispatchSheetDismissal(true, false);
  assert.equal(calls, 1);
});
