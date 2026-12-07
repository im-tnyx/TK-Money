import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveEditorKeyboardInset, resolveEditorKeyboardTop, resolveFocusedScrollOffset, resolveKeyboardHostOverlap } from '../../src/shared/ui/keyboard-viewport-policy';

test('keyboard overlap is residual and replaces rather than adds to the safe area', () => {
  assert.equal(resolveEditorKeyboardInset(0, 844, null), null);
  assert.equal(resolveEditorKeyboardInset(0, 844, 544), 300);
  assert.equal(resolveEditorKeyboardInset(0, 700, 544), 156);
  assert.equal(resolveEditorKeyboardInset(0, 544, 544), 0);
  assert.equal(resolveEditorKeyboardInset(24, 520, 544), 0);
  assert.equal(resolveEditorKeyboardInset(24, 600, 544), 80);
  assert.equal(resolveEditorKeyboardInset(0, 844, null) ?? 34, 34);
  assert.equal(resolveEditorKeyboardInset(0, 544, 544) ?? 34, 0);
  assert.equal(resolveEditorKeyboardInset(0, 844, 544) ?? 34, 300);
  assert.equal(resolveKeyboardHostOverlap(700, 544), 156);
  assert.equal(resolveEditorKeyboardInset(0, 0, 544), null);
  assert.equal(resolveEditorKeyboardInset(0, 844, Number.NaN), null);
});

test('editor accepts real docked keyboard frames and ignores iOS floating or invalid frames', () => {
  const screen = { width: 390, height: 844 };
  const docked = { screenX: 0, screenY: 544, width: 390, height: 300 };
  assert.equal(resolveEditorKeyboardTop('android', screen, docked), 544);
  assert.equal(resolveEditorKeyboardTop('ios', screen, docked), 544);
  assert.equal(resolveEditorKeyboardTop('ios', screen, { ...docked, screenX: 20, width: 350, screenY: 300 }), null);
  assert.equal(resolveEditorKeyboardTop('ios', screen, { ...docked, screenY: 0 }), null);
  assert.equal(resolveEditorKeyboardTop('android', screen, { ...docked, screenY: 844 }), null);
  assert.equal(resolveEditorKeyboardTop('android', screen, { ...docked, height: 0 }), null);
  assert.equal(resolveEditorKeyboardTop('android', screen, undefined), null);
});

const base = { offset: 0, viewportHeight: 420, contentHeight: 780, fieldTop: 120, fieldHeight: 46, topClearance: 80, bottomClearance: 16 };

test('focused scrolling moves only an obscured field and leaves a visible field alone', () => {
  assert.equal(resolveFocusedScrollOffset(base), null);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 580 }), 222);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 580, offset: 222 }), null);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 120, offset: 222 }), 40);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 740, fieldHeight: 46 }), 360);
});

test('focus correction respects native-resized viewports, content limits and invalid measurements', () => {
  assert.equal(resolveFocusedScrollOffset({ ...base, viewportHeight: 300, fieldTop: 580 }), 342);
  assert.equal(resolveFocusedScrollOffset({ ...base, viewportHeight: 80 }), null);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldHeight: 0 }), null);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: Number.NaN }), null);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 40 }), null);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 200, fieldHeight: 400 }), 120);
  assert.equal(resolveFocusedScrollOffset({ ...base, contentHeight: 400, fieldTop: 340 }), null);
});
