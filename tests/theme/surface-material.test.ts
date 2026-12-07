import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSurfaceChrome, resolveSurfaceMaterial, type SurfaceVariant } from '../../src/shared/theme/surface-material';

test('popup and sheet share Liquid fill and chrome at equal rendering capabilities', () => {
  const native = resolveSurfaceMaterial('sheet', 'glass', 'native', 'ios', false);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'native', 'ios', false), native);
  assert.equal(native.nativeBlur, true);
  assert.equal(native.fillRole, 'surfaceGlass');
  const fallback = resolveSurfaceMaterial('sheet', 'glass', 'native', 'android', false);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'native', 'android', false), fallback);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'translucent', 'android', true), fallback);
  assert.equal(fallback.fillRole, 'surfaceLiquidSheet');
  assert.equal(fallback.nativeBlur, false);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'native', 'android', true), native);
  assert.deepEqual(resolveSurfaceChrome('glass'), { glass: true, borderRole: 'surfaceLiquidBorder', backdropRole: 'sheetBackdropLiquid' });
});

test('Solid, Reduce Transparency and existing card, toolbar and navigation roles stay governed', () => {
  for (const variant of ['bar', 'card', 'sheet', 'toolbar', 'popup'] as SurfaceVariant[]) {
    for (const [style, effect] of [['solid', 'native'], ['glass', 'disabled']] as const) {
      const material = resolveSurfaceMaterial(variant, style, effect, 'ios', true);
      assert.deepEqual(material, { glass: false, borderRole: 'surfaceBorder', backdropRole: 'sheetBackdropSolid', nativeBlur: false, fillRole: 'surface' });
    }
  }
  assert.equal(resolveSurfaceMaterial('card', 'glass', 'native', 'ios', false).fillRole, 'surfaceGlassCard');
  assert.equal(resolveSurfaceMaterial('card', 'glass', 'native', 'android', true).fillRole, 'surfaceGlassFallback');
  assert.equal(resolveSurfaceMaterial('toolbar', 'glass', 'native', 'ios', true).nativeBlur, false);
  assert.equal(resolveSurfaceMaterial('toolbar', 'glass', 'native', 'ios', true).fillRole, 'surfaceGlassCard');
  assert.equal(resolveSurfaceMaterial('bar', 'glass', 'native', 'android', true).fillRole, 'surfaceGlass');
  assert.equal(resolveSurfaceMaterial('bar', 'glass', 'native', 'android', false).fillRole, 'surfaceGlassFallback');
});
