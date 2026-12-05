import assert from 'node:assert/strict';
import test from 'node:test';

import { appFonts, parseAppFont, resolveFinancialFontStyle, resolveFontStyle, type AppFontWeight } from '../../src/shared/theme/app-font';

const weights: AppFontWeight[] = ['200', '300', '400', '500', '600', '700'];

test('font preference defaults to System and resolves legacy Manrope to Comfortaa', () => {
  assert.deepEqual(appFonts, ['system', 'inter', 'comfortaa']);
  for (const font of appFonts) assert.equal(parseAppFont(font), font);
  assert.equal(parseAppFont(null), 'system');
  assert.equal(parseAppFont('unknown'), 'system');
  assert.equal(parseAppFont('manrope'), 'comfortaa');
});

test('font roles resolve all used weights and keep System as the startup fallback', () => {
  for (const weight of weights) {
    assert.deepEqual(resolveFontStyle('system', weight, true), { fontWeight: weight });
    assert.deepEqual(resolveFontStyle('inter', weight, false), { fontWeight: weight });
    assert.deepEqual(resolveFontStyle('comfortaa', weight, false), { fontWeight: weight });
    assert.match(String(resolveFontStyle('inter', weight, true).fontFamily), new RegExp(`^Inter_${weight}`));
    assert.match(String(resolveFontStyle('comfortaa', weight, true).fontFamily), new RegExp(`^Comfortaa_${weight === '200' ? '300' : weight}`));
    assert.equal(resolveFontStyle('inter', weight, true).fontWeight, 'normal');
    assert.equal(resolveFontStyle('comfortaa', weight, true).fontWeight, 'normal');
  }
});

test('financial roles preserve tabular numeric intent and avoid Comfortaa proportional figures', () => {
  assert.deepEqual(resolveFinancialFontStyle('comfortaa', '600', true), { fontWeight: '600', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('system', '700', true), { fontWeight: '700', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('inter', '600', true), { fontFamily: 'Inter_600SemiBold', fontWeight: 'normal', fontVariant: ['tabular-nums'] });
  assert.deepEqual(resolveFinancialFontStyle('inter', '600', false), { fontWeight: '600', fontVariant: ['tabular-nums'] });
});
