import assert from 'node:assert/strict';
import test from 'node:test';

import { appFonts, parseAppFont, resolveFinancialFontStyle, resolveFontStyle, type AppFontWeight } from '../../src/shared/theme/app-font';

const weights: AppFontWeight[] = ['200', '300', '400', '500', '600', '700'];

test('font preference defaults to System and resolves legacy Manrope and Comfortaa to Nunito', () => {
  assert.deepEqual(appFonts, ['system', 'inter', 'nunito']);
  for (const font of appFonts) assert.equal(parseAppFont(font), font);
  assert.equal(parseAppFont(null), 'system');
  assert.equal(parseAppFont('unknown'), 'system');
  assert.equal(parseAppFont('manrope'), 'nunito');
  assert.equal(parseAppFont('comfortaa'), 'nunito');
});

test('font roles resolve all used weights and keep System as the startup fallback', () => {
  for (const weight of weights) {
    assert.deepEqual(resolveFontStyle('system', weight, true), { fontWeight: weight });
    assert.deepEqual(resolveFontStyle('inter', weight, false), { fontWeight: weight });
    assert.deepEqual(resolveFontStyle('nunito', weight, false), { fontWeight: weight });
    assert.match(String(resolveFontStyle('inter', weight, true).fontFamily), new RegExp(`^Inter_${weight}`));
    assert.match(String(resolveFontStyle('nunito', weight, true).fontFamily), new RegExp(`^Nunito_${weight}`));
    assert.equal(resolveFontStyle('inter', weight, true).fontWeight, 'normal');
    assert.equal(resolveFontStyle('nunito', weight, true).fontWeight, 'normal');
  }
});

test('financial roles preserve tabular numeric intent and retain the selected Nunito face', () => {
  assert.deepEqual(resolveFinancialFontStyle('nunito', '600', true), { fontFamily: 'Nunito_600SemiBold', fontWeight: 'normal', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('nunito', '600', false), { fontWeight: '600', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('system', '700', true), { fontWeight: '700', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('inter', '600', true), { fontFamily: 'Inter_600SemiBold', fontWeight: 'normal', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('inter', '600', false), { fontWeight: '600', fontVariant: ['tabular-nums'] });
});
