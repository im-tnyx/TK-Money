import assert from 'node:assert/strict';
import test from 'node:test';

import { appFonts, parseAppFont, resolveFontStyle, type AppFontWeight } from '../../src/shared/theme/app-font';

const weights: AppFontWeight[] = ['200', '300', '400', '500', '600', '700'];

test('font preference defaults to System for missing or invalid values', () => {
  assert.deepEqual(appFonts, ['system', 'inter', 'manrope']);
  for (const font of appFonts) assert.equal(parseAppFont(font), font);
  assert.equal(parseAppFont(null), 'system');
  assert.equal(parseAppFont('unknown'), 'system');
});

test('font roles resolve all used weights and keep System as the startup fallback', () => {
  for (const weight of weights) {
    assert.deepEqual(resolveFontStyle('system', weight, true), { fontWeight: weight });
    assert.deepEqual(resolveFontStyle('inter', weight, false), { fontWeight: weight });
    for (const font of ['inter', 'manrope'] as const) {
      const style = resolveFontStyle(font, weight, true);
      assert.match(String(style.fontFamily), new RegExp(`^${font === 'inter' ? 'Inter' : 'Manrope'}_${weight}`));
      assert.equal(style.fontWeight, 'normal');
    }
  }
});
