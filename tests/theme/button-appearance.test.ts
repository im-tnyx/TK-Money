import assert from 'node:assert/strict';
import test from 'node:test';
import { palette } from '../../src/shared/theme/palette';
import { resolveThemeColors } from '../../src/shared/theme/tokens';
import { buttonMetrics, isButtonBlocked, resolveButtonAppearance, resolveButtonWidth, type ButtonTone } from '../../src/shared/ui/button-appearance';

test('button metrics preserve minimum tap targets and width is independent of variant', () => {
  for (const size of ['sm', 'md', 'lg'] as const) {
    assert.ok(buttonMetrics[size].minHeight >= 44);
    assert.equal(resolveButtonWidth('auto', size), undefined);
    assert.equal(resolveButtonWidth('full', size), '100%');
    assert.equal(resolveButtonWidth(160, size), 160);
    assert.equal(resolveButtonWidth(1, size), buttonMetrics[size].minHeight);
    for (const invalid of [0, -1, NaN, Infinity]) assert.equal(resolveButtonWidth(invalid, size), undefined);
  }
  assert.equal(buttonMetrics.md.minHeight, 48);
  assert.equal(buttonMetrics.md.horizontalPadding, 12);
});

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const v = ((n >> shift) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

test('all semantic filled buttons have readable text contrast in every current accent and theme', () => {
  const tones: ButtonTone[] = ['accent', 'neutral', 'destructive'];
  for (const theme of ['light', 'dark'] as const) {
    for (const accent of ['green', 'blue', 'violet', 'teal', 'red'] as const) {
      const colors = resolveThemeColors(theme, accent);
      for (const tone of tones) {
        const expected = tone === 'accent' ? colors.accent : tone === 'neutral' ? colors.textPrimary : colors.destructive;
        const filled = resolveButtonAppearance(colors, theme === 'dark', 'filled', tone);
        assert.equal(filled.backgroundColor, expected);
        assert.equal(filled.foreground, theme === 'dark' ? palette.midnight : palette.white);
        assert.equal(filled.outlined, false);
        const values = [luminance(filled.foreground), luminance(filled.backgroundColor)];
        assert.ok((Math.max(...values) + 0.05) / (Math.min(...values) + 0.05) >= 4.5, theme + ' ' + accent + ' ' + tone);
        assert.deepEqual(resolveButtonAppearance(colors, theme === 'dark', 'outline', tone), {
          foreground: expected, backgroundColor: 'transparent', borderColor: expected, outlined: true,
        });
        assert.deepEqual(resolveButtonAppearance(colors, theme === 'dark', 'ghost', tone), {
          foreground: expected, backgroundColor: 'transparent', borderColor: 'transparent', outlined: false,
        });
      }
    }
  }
});

test('both disabled and loading block action admission', () => {
  assert.equal(isButtonBlocked(false, false), false);
  assert.equal(isButtonBlocked(true, false), true);
  assert.equal(isButtonBlocked(false, true), true);
  assert.equal(isButtonBlocked(true, true), true);
});
