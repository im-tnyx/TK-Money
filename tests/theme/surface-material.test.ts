import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSurfaceChrome, resolveSurfaceMaterial, type SurfaceVariant } from '../../src/shared/theme/surface-material';

test('popup and sheet resolve the same approved overlay material regardless of Android scene target', () => {
  const native = resolveSurfaceMaterial('sheet', 'glass', 'native', 'ios', false);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'native', 'ios', false), native);
  assert.equal(native.nativeBlur, true);
  assert.equal(native.fillRole, 'surfaceGlass');
  const fallback = resolveSurfaceMaterial('sheet', 'glass', 'native', 'android', false);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'native', 'android', false), fallback);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'translucent', 'android', true), fallback);
  assert.equal(fallback.fillRole, 'surfaceLiquidSheet');
  assert.equal(fallback.nativeBlur, false);
  assert.deepEqual(resolveSurfaceMaterial('popup', 'glass', 'native', 'android', true), fallback);
  assert.deepEqual(resolveSurfaceMaterial('sheet', 'glass', 'native', 'android', true), fallback);
  assert.deepEqual(resolveSurfaceChrome('glass'), { glass: true, borderRole: 'surfaceLiquidBorder', backdropRole: 'sheetBackdropLiquid' });
});

test('Solid, Reduce Transparency and existing card, toolbar and navigation roles stay governed', () => {
  for (const variant of ['bar', 'card', 'sheet', 'toolbar', 'popup', 'sticky'] as SurfaceVariant[]) {
    for (const [style, effect] of [['solid', 'native'], ['glass', 'disabled']] as const) {
      const material = resolveSurfaceMaterial(variant, style, effect, 'ios', true);
      assert.deepEqual(material, { glass: false, borderRole: 'surfaceBorder', backdropRole: 'sheetBackdropSolid', nativeBlur: false, fillRole: variant === 'sheet' || variant === 'popup' || variant === 'sticky' ? 'canvas' : 'surface' });
    }
  }
  assert.equal(resolveSurfaceMaterial('card', 'glass', 'native', 'ios', false).fillRole, 'surfaceGlassCard');
  assert.equal(resolveSurfaceMaterial('card', 'glass', 'native', 'android', true).fillRole, 'surfaceGlassFallback');
  assert.equal(resolveSurfaceMaterial('toolbar', 'glass', 'native', 'ios', true).nativeBlur, false);
  assert.equal(resolveSurfaceMaterial('toolbar', 'glass', 'native', 'ios', true).fillRole, 'surfaceGlassCard');
  assert.equal(resolveSurfaceMaterial('bar', 'glass', 'native', 'android', true).fillRole, 'surfaceGlass');
  assert.equal(resolveSurfaceMaterial('bar', 'glass', 'native', 'android', false).fillRole, 'surfaceGlassFallback');
});

test('popup never diverges from the sheet profile across platform, theme and target state', () => {
  for (const platform of ['android', 'ios', 'web'] as const) {
    for (const style of ['solid', 'glass'] as const) {
      for (const effect of ['native', 'translucent', 'disabled'] as const) {
        for (const hasTarget of [false, true]) {
          assert.deepEqual(
            resolveSurfaceMaterial('popup', style, effect, platform, hasTarget),
            resolveSurfaceMaterial('sheet', style, effect, platform, false),
            [platform, style, effect, hasTarget].join('/'),
          );
        }
      }
    }
  }
});

test('Solid and Reduce Transparency overlays use the approved canvas role, not the card surface', () => {
  for (const platform of ['ios', 'android', 'web']) {
    for (const hasTarget of [false, true]) {
      for (const [style, effect] of [['solid', 'native'], ['solid', 'translucent'], ['glass', 'disabled']] as const) {
        for (const variant of ['sheet', 'popup', 'sticky'] as const) {
          assert.equal(resolveSurfaceMaterial(variant, style, effect, platform, hasTarget).fillRole, 'canvas');
        }
        for (const variant of ['card', 'bar', 'toolbar'] as const) {
          assert.equal(resolveSurfaceMaterial(variant, style, effect, platform, hasTarget).fillRole, 'surface');
        }
      }
    }
  }
});

test('docked summary shares existing flat overlay material without recursive Android blur', () => {
  for (const platform of ['android', 'ios', 'web']) {
    for (const style of ['solid', 'glass'] as const) {
      for (const effect of ['native', 'translucent', 'disabled'] as const) {
        for (const hasTarget of [false, true]) {
          assert.deepEqual(resolveSurfaceMaterial('sticky', style, effect, platform, hasTarget),
            resolveSurfaceMaterial('sheet', style, effect, platform, false));
        }
      }
    }
  }
  assert.equal(resolveSurfaceMaterial('sticky', 'glass', 'native', 'android', true).nativeBlur, false);
  assert.equal(resolveSurfaceMaterial('sticky', 'glass', 'native', 'ios', false).nativeBlur, true);
});
