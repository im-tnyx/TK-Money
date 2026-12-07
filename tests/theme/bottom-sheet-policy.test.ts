import assert from 'node:assert/strict';
import test from 'node:test';

import { cardTokens, inputTokens, layout, settingsRow, sheetTokens, spacing } from '../../src/shared/theme/tokens';
import { dockedKeyboardOverlap, dispatchSheetDismissal, isSheetDismissBlocked, resolveBottomSheetInsets, resolveAndroidKeyboardAnimationDuration, resolveAndroidKeyboardHostOverlap } from '../../src/shared/ui/bottom-sheet-policy';

test('sheet tokens preserve established geometry and share the 24dp card/input radius', () => {
  assert.equal(sheetTokens.radius, 24);
  assert.equal(sheetTokens.radius, cardTokens.radius);
  assert.equal(sheetTokens.radius, inputTokens.outline.borderRadius);
  assert.equal(sheetTokens.maxHeight, '85%');
  assert.equal(sheetTokens.topClearance, 16);
  assert.equal(sheetTokens.bottomContentGap, 16);
  assert.equal(sheetTokens.bottomContentGap, spacing.lg);
  assert.equal(sheetTokens.bottomContentGap, layout.sheetHorizontalPadding);
  assert.equal(sheetTokens.footerGap, 8);
  assert.equal(sheetTokens.roomyFooterGap, 12);
  assert.equal(sheetTokens.headerMinHeight, settingsRow.minHeight);
  assert.deepEqual(sheetTokens.headerGaps, { compact: 12, standard: 16 });
  assert.deepEqual(sheetTokens.contentGaps, { none: 0, standard: 8, roomy: 12 });
  assert.equal(sheetTokens.actionMinSize, 48);
  assert.equal(sheetTokens.contentBottomPadding, 0);
  assert.equal(sheetTokens.pressedOpacity, 0.65);
});

test('bottom sheet adds one 16dp gutter inside horizontal and bottom safe areas', () => {
  assert.deepEqual(resolveBottomSheetInsets({ top: 0, bottom: 0, left: 0, right: 0 }), {
    marginTop: 16, paddingLeft: 16, paddingRight: 16, paddingBottom: 16,
  });
  assert.deepEqual(resolveBottomSheetInsets({ top: 47, bottom: 34, left: 44, right: 8 }), {
    marginTop: 63, paddingLeft: 60, paddingRight: 24, paddingBottom: 50,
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

test('docked keyboard keeps a single 16dp bottom action gutter without adding the covered safe area', () => {
  const ios = { top: 47, bottom: 34, left: 0, right: 0 };
  const android = { top: 0, bottom: 0, left: 0, right: 0 };
  assert.deepEqual(resolveBottomSheetInsets(ios, true),
    { marginTop: 63, paddingLeft: 16, paddingRight: 16, paddingBottom: 16 });
  assert.deepEqual(resolveBottomSheetInsets(android, true),
    { marginTop: 16, paddingLeft: 16, paddingRight: 16, paddingBottom: 16 });
  assert.deepEqual(resolveBottomSheetInsets({ ...ios, left: 44, right: 8 }, true),
    { marginTop: 63, paddingLeft: 60, paddingRight: 24, paddingBottom: 16 });
  assert.equal(resolveBottomSheetInsets(ios, false).paddingBottom, 50);
  assert.equal(resolveBottomSheetInsets(android, false).paddingBottom, 16);
  const screen = { width: 390, height: 844 };
  assert.equal(dockedKeyboardOverlap(screen, { screenX: 0, screenY: 544, width: 390, height: 300 }), 300);
  assert.equal(dockedKeyboardOverlap(screen, { screenX: 20, screenY: 300, width: 350, height: 300 }), 0);
  assert.equal(dockedKeyboardOverlap(screen, { screenX: 0, screenY: 844, width: 390, height: 300 }), 0);
});

test('the same bottom content gap is retained across navigation modes and keyboard open/close', () => {
  // Representative inset values, not hardcoded device-specific navigation heights.
  for (const [label, bottom] of [['zero inset', 0], ['small inset', 4], ['Android gesture example', 24], ['Android three-button example', 48], ['iPhone home indicator example', 34], ['fractional native inset', 23.5]] as const) {
    const insets = { top: 24, left: 0, right: 0, bottom };
    const closed = resolveBottomSheetInsets(insets, false);
    assert.equal(closed.paddingBottom, bottom + 16, label);
    assert.equal(closed.paddingBottom - bottom, 16, label);
    assert.equal(resolveBottomSheetInsets(insets, true).paddingBottom, 16, label);
    assert.deepEqual(resolveBottomSheetInsets(insets, false), closed, label);
    assert.equal(resolveBottomSheetInsets(insets).paddingBottom, bottom + 16, label);
  }
});

test('Android residual keyboard overlap avoids double-moving a resized host', () => {
  assert.equal(resolveAndroidKeyboardHostOverlap(844, null), 0);
  assert.equal(resolveAndroidKeyboardHostOverlap(null, 544), 0);
  assert.equal(resolveAndroidKeyboardHostOverlap(844, 544), 300);
  assert.equal(resolveAndroidKeyboardHostOverlap(700, 544), 156);
  assert.equal(resolveAndroidKeyboardHostOverlap(544, 544), 0);
  assert.equal(resolveAndroidKeyboardHostOverlap(520, 544), 0);
  assert.equal(resolveAndroidKeyboardHostOverlap(844, Number.NaN), 0);
});

test('Android keyboard settling uses event duration, a zero-duration fallback, or no animation for Reduce Motion', () => {
  assert.equal(resolveAndroidKeyboardAnimationDuration(240, false), 240);
  assert.equal(resolveAndroidKeyboardAnimationDuration(0, false), 180);
  assert.equal(resolveAndroidKeyboardAnimationDuration(Number.NaN, false), 180);
  assert.equal(resolveAndroidKeyboardAnimationDuration(240, true), 0);
});
