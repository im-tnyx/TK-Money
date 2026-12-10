import assert from 'node:assert/strict';
import test from 'node:test';
import { accountFormTokens } from '../../src/shared/theme/tokens';
import { resolveDisclosureOpticalGeometry } from '../../src/shared/ui/disclosure-optical-geometry';

test('tight payment disclosure retains pinned glyph scale and removes only horizontal whitespace', () => {
  const size = accountFormTokens.paymentMode.disclosureIconSize;
  assert.equal(size, 32);
  assert.equal(accountFormTokens.paymentMode.disclosureGap, 4);
  const glyphs = [
    ['arrow_right', 404, 548.31],
    ['arrow_drop_down', 335.69, 624.31],
  ] as const;
  for (const [name, xMin, xMax] of glyphs) {
    const { canvasWidth, viewBox } = resolveDisclosureOpticalGeometry(name, size);
    const [x, y, w, h] = viewBox.split(' ').map(Number);
    assert.ok(x !== undefined && y !== undefined && w !== undefined && h !== undefined);
    assert.equal(x, xMin);
    assert.equal(y, -960);
    assert.equal(w, xMax - xMin);
    assert.equal(h, 960);
    assert.ok(canvasWidth > 0 && canvasWidth < size);
    assert.ok(Math.abs(canvasWidth / w - size / h) < 1e-8);
  }
});
