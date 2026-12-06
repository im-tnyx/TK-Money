import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveFontStyle } from '../../src/shared/theme/app-font';
import { typographyTokens } from '../../src/shared/theme/tokens';

test('semantic roles preserve the approved sizes, platform title sizes and navigation weights', () => {
  assert.equal(typographyTokens.brandTitle.fontSize, 32);
  assert.equal(typographyTokens.displayBalance.fontSize, 32);
  assert.equal(typographyTokens.financialAmount.fontSize, 16);
  assert.equal(typographyTokens.currencySymbol.fontSize, 24);
  assert.equal(typographyTokens.accountCurrencySymbol.fontSize, 24);
  assert.equal(typographyTokens.currencyChoiceSymbol.fontSize, 20);
  assert.deepEqual(typographyTokens.screenTitle('ios'), { fontSize: 17, fontWeight: '600' });
  assert.deepEqual(typographyTokens.screenTitle('android'), { fontSize: 20, fontWeight: '500' });
  assert.deepEqual(typographyTokens.sectionHeading, { fontSize: 14, fontWeight: '700' });
  assert.deepEqual(typographyTokens.navigationLabel, { fontSize: 11, lineHeight: 14, fontWeight: '200' });
  assert.deepEqual(typographyTokens.navigationLabelActive, { fontSize: 11, lineHeight: 14, fontWeight: '300' });
  assert.deepEqual(typographyTokens.financialAmount.fontVariant, ['tabular-nums']);
  assert.deepEqual(typographyTokens.displayBalance.fontVariant, ['tabular-nums']);
});

test('font selection changes family without changing semantic role dimensions', () => {
  for (const role of [typographyTokens.brandTitle, typographyTokens.financialAmount, typographyTokens.sectionHeading, typographyTokens.body, typographyTokens.secondary, typographyTokens.button, typographyTokens.navigationLabel]) {
    for (const font of ['system', 'inter', 'nunito'] as const) {
      const style = { ...role, ...resolveFontStyle(font, role.fontWeight, true) };
      assert.equal(style.fontSize, role.fontSize);
      if ('lineHeight' in role) assert.equal(style.lineHeight, role.lineHeight);
    }
  }
});

test('financial samples include INR, decimals, negatives, percentages and Indian grouping', () => {
  const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
  assert.equal(currency.format(1234567.89).replace(/\s/g, ''), '₹12,34,567.89');
  assert.equal(currency.format(-1234.5).replace(/\s/g, ''), '-₹1,234.50');
  assert.equal(new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 }).format(0.125), '12.5%');
  assert.deepEqual(typographyTokens.financialAmount.fontVariant, ['tabular-nums']);
});
