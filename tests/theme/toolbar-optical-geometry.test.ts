import assert from 'node:assert/strict';
import test from 'node:test';
import { buttonTokens } from '../../src/shared/theme/tokens';
import { resolveToolbarOpticalViewBox, type ToolbarOpticalSymbolName } from '../../src/shared/ui/toolbar-optical-geometry';

test('toolbar glyphs use centered 18dp Back/Add and 16dp Close/Save visible heights', () => {
  const { iconSize, visibleIconSize, compactVisibleIconSize, visualSize } = buttonTokens.toolbar;
  assert.equal(visibleIconSize, 18);
  assert.equal(compactVisibleIconSize, 16);
  assert.equal(iconSize, 28);
  assert.equal(visualSize, 36);
  const glyphs = [
    ['chevron_left', 468, 424.62], ['chevron_right', 468, 424.62],
    ['add', 480, 480], ['close', 480, 504.62], ['save', 480, 640],
  ] as const satisfies readonly (readonly [ToolbarOpticalSymbolName, number, number])[];
  for (const [name, centerX, height] of glyphs) {
    const [x, y, w, h] = resolveToolbarOpticalViewBox(name, iconSize).split(' ').map(Number);
    assert.ok(x !== undefined && y !== undefined && w !== undefined && h !== undefined);
    const expectedVisibleSize = name === 'close' || name === 'save' ? 16 : 18;
    assert.ok(Math.abs(height * iconSize / h - expectedVisibleSize) < 1e-8);
    assert.equal(w, h);
    assert.ok(Math.abs(x + w / 2 - centerX) < 1e-8);
    assert.ok(Math.abs(y + h / 2 + 480) < 1e-8);
  }
});
