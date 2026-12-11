import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorKeyboardWorkGate, resolveAndroidEditorKeyboardTop, resolveAndroidEditorViewportHeight, resolveEditorKeyboardInset, resolveEditorKeyboardTop, resolveFocusedScrollOffset, resolveKeyboardHostOverlap } from '../../src/shared/ui/keyboard-viewport-policy';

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
  // A native offset reset after the first character must reveal the same
  // focused field again; subsequent characters at the repaired offset do not jump.
  let offset = resolveFocusedScrollOffset({ ...base, fieldTop: 580, offset: 0 });
  assert.equal(offset, 222);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 580, offset: offset! }), null);
  offset = resolveFocusedScrollOffset({ ...base, fieldTop: 580, offset: 25 });
  assert.equal(offset, 222);
  assert.equal(resolveFocusedScrollOffset({ ...base, fieldTop: 580, offset: offset! }), null);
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

test('Android derives the keyboard edge in closed-host coordinates without adding the navigation bar twice', () => {
  // The event top can be below the actual keyboard by the system navigation inset.
  assert.equal(resolveAndroidEditorKeyboardTop(544, 300, 844, 24), 520);
  assert.equal(resolveAndroidEditorKeyboardTop(544, 300, 844, 48), 496);
  assert.equal(resolveAndroidEditorKeyboardTop(544, 300, 844, 0), 544);
  // Already-correct or earlier event edges are retained.
  assert.equal(resolveAndroidEditorKeyboardTop(520, 300, 844, 24), 520);
  assert.equal(resolveAndroidEditorKeyboardTop(510, 300, 844, 24), 510);
  // The closed host can use an origin shifted by the status/cutout inset.
  assert.equal(resolveAndroidEditorKeyboardTop(520, 300, 820, 24), 496);
  // Invalid geometry cannot force an invented edge.
  assert.equal(resolveAndroidEditorKeyboardTop(520, 0, 844, 24), 520);
  assert.equal(resolveAndroidEditorKeyboardTop(520, 300, 200, 24), 520);
  assert.equal(resolveAndroidEditorKeyboardTop(520, 300, 844, -1), 520);
});

test('Android keyboard boundary and viewport preserve the 16dp focus gap for resized and full hosts', () => {
  const top = resolveAndroidEditorKeyboardTop(544, 300, 844, 24);
  for (const [hostHeight, layoutHeight] of [[844, 544], [520, 544], [700, 544], [520, 520]] as const) {
    const inset = resolveEditorKeyboardInset(0, hostHeight, top) ?? 0;
    const visible = resolveAndroidEditorViewportHeight(layoutHeight, hostHeight, inset);
    assert.equal(visible, 520);
    const fieldTop = 734;
    const fieldHeight = 46;
    const target = resolveFocusedScrollOffset({ ...base, viewportHeight: visible, contentHeight: 796, fieldTop, fieldHeight });
    assert.equal(target, 276);
    assert.equal(top - (fieldTop + fieldHeight - target!), 16);
  }
  assert.equal(resolveAndroidEditorViewportHeight(500, 520, 0), 500);
  assert.equal(resolveAndroidEditorViewportHeight(520, 0, 0), 0);
  assert.equal(resolveAndroidEditorViewportHeight(520, 520, 600), 0);
});

test('keyboard show queued before manual drag still reconciles the viewport without revealing focus', () => {
  const gate = createEditorKeyboardWorkGate();
  const show = gate.capture();
  gate.beginDrag();
  // A non-resizing host still needs its residual overlap even during a drag.
  assert.equal(show.isCurrent(), true);
  assert.equal(resolveEditorKeyboardInset(0, 844, 520), 324);
  assert.equal(show.canReveal(), false);
  gate.endDrag();
  assert.equal(show.isCurrent(), true);
  assert.equal(show.canReveal(), false, 'the pre-drag focus callback must not revive');
  assert.equal(gate.capture().canReveal(), true, 'fresh work can reveal after the drag');
});

test('keyboard hide queued before manual drag clears the old inset even if measurement returns after drag end', () => {
  const gate = createEditorKeyboardWorkGate();
  let inset: number | null = 324;
  const hide = gate.capture();
  gate.beginDrag();
  gate.endDrag();
  if (hide.isCurrent()) inset = resolveEditorKeyboardInset(0, 844, null);
  assert.equal(inset, null);
  assert.equal(inset ?? 24, 24, 'restore the ordinary bottom safe area');
  assert.equal(hide.canReveal(), false);
});

test('work requested during a drag never reveals focus, and superseded or route-cancelled work cannot update the viewport', () => {
  const gate = createEditorKeyboardWorkGate();
  const earlier = gate.capture();
  gate.beginDrag();
  gate.invalidate();
  const duringDrag = gate.capture();
  assert.equal(earlier.isCurrent(), false);
  assert.equal(duringDrag.isCurrent(), true);
  assert.equal(duringDrag.canReveal(), false);
  gate.endDrag();
  assert.equal(duringDrag.canReveal(), false);
  gate.invalidate();
  assert.equal(duringDrag.isCurrent(), false);
  const next = gate.capture();
  assert.equal(next.isCurrent(), true);
  assert.equal(next.canReveal(), true);
  gate.invalidate(); // route blur or overlay suspension
  assert.equal(next.isCurrent(), false);
  assert.equal(next.canReveal(), false);
});


test('revealing the measured amount row also reveals its multiline error below the input', () => {
  const visibleInput = { offset: 100, viewportHeight: 400, contentHeight: 900,
    fieldTop: 400, fieldHeight: 56, topClearance: 80, bottomClearance: 16 };
  assert.equal(resolveFocusedScrollOffset(visibleInput), null);
  const errorRegion = { ...visibleInput, fieldTop: 380, fieldHeight: 128 };
  assert.equal(resolveFocusedScrollOffset(errorRegion), 124);
  assert.equal(resolveFocusedScrollOffset({ ...errorRegion, offset: 124 }), null);
  // An error taller than the available viewport keeps the start of the row
  // accessible; ordinary scrolling can reveal the rest.
  assert.equal(resolveFocusedScrollOffset({ ...errorRegion, fieldHeight: 500 }), 300);
  assert.equal(resolveFocusedScrollOffset({ ...visibleInput, offset: 124 }), null);
});
