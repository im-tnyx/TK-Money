import assert from 'node:assert/strict';
import test from 'node:test';
import { accountFormTokens } from '../../src/shared/theme/tokens';
import { resolveDisclosureOpticalGeometry } from '../../src/shared/ui/disclosure-optical-geometry';

test('tight payment disclosure keeps one compact width and text origin across both states without rescaling pinned glyphs', () => {
  const size = accountFormTokens.paymentMode.disclosureIconSize;
  assert.equal(size, 32);
  assert.equal(accountFormTokens.paymentMode.disclosureGap, 6);
  const glyphs = [
    ['arrow_right', 404, 548.31],
    ['arrow_drop_down', 335.69, 624.31],
  ] as const;
  const closed = resolveDisclosureOpticalGeometry('arrow_right', size);
  const opened = resolveDisclosureOpticalGeometry('arrow_drop_down', size);
  assert.equal(closed.canvasWidth, opened.canvasWidth);
  assert.ok(Math.abs(closed.canvasWidth - (624.31 - 335.69) * size / 960) < 1e-8);
  const gap = accountFormTokens.paymentMode.disclosureGap;
  assert.equal(closed.canvasWidth + gap, opened.canvasWidth + gap);
  for (const [name, xMin, xMax] of glyphs) {
    const { canvasWidth, viewBox } = resolveDisclosureOpticalGeometry(name, size);
    const [x, y, w, h] = viewBox.split(' ').map(Number);
    assert.ok(x !== undefined && y !== undefined && w !== undefined && h !== undefined);
    assert.ok(x <= xMin + 1e-8 && x + w >= xMax - 1e-8);
    assert.ok(Math.abs(x + w / 2 - (xMin + xMax) / 2) < 1e-8);
    assert.equal(y, -960);
    assert.ok(Math.abs(w - (624.31 - 335.69)) < 1e-8);
    assert.equal(h, 960);
    assert.ok(canvasWidth > 0 && canvasWidth < size);
    assert.ok(Math.abs(canvasWidth / w - size / h) < 1e-8);
  }
});
