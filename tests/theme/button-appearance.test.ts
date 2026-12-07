import assert from 'node:assert/strict';
import test from 'node:test';
import { palette } from '../../src/shared/theme/palette';
import { size as physicalSize } from '../../src/shared/theme/primitives';
import { buttonTokens, radius, resolveThemeColors, surfaceShape } from '../../src/shared/theme/tokens';
import { isButtonBlocked, resolveButtonAppearance, resolveButtonWidth, resolveToolbarButtonAppearance, shouldMuteButton, type ButtonTone } from '../../src/shared/ui/button-appearance';

test('pill radius and Button geometry are governed by physical, semantic and component tokens', () => {
  assert.equal(physicalSize.dp999, 999);
  assert.equal(radius.full, physicalSize.dp999);
  assert.equal(buttonTokens.radius, radius.full);
  assert.equal(surfaceShape.cornerRadius, 24);
  assert.equal(buttonTokens.contentGap, physicalSize.dp8);
  assert.equal(buttonTokens.verticalPadding, physicalSize.dp8);
  assert.equal(buttonTokens.mutedOpacity, 0.65);
  assert.equal(buttonTokens.compactVerticalPadding, physicalSize.dp2);
  assert.equal(buttonTokens.compactContentGap, 0);
  assert.equal(buttonTokens.compactLeadingPadding, physicalSize.dp4);
  assert.deepEqual(buttonTokens.sizes, {
    xs: { visualHeight: 30, touchHeight: 44, horizontalPadding: 8, iconSize: 16 },
    sm: { visualHeight: 36, touchHeight: 44, horizontalPadding: 12, iconSize: 16 },
    md: { visualHeight: 40, touchHeight: 44, horizontalPadding: 12, iconSize: 20 },
    lg: { visualHeight: 46, touchHeight: 46, horizontalPadding: 16, iconSize: 24 },
  });
});

test('button metrics preserve minimum tap targets and width is independent of variant', () => {
  for (const size of ['xs', 'sm', 'md', 'lg'] as const) {
    assert.ok(buttonTokens.sizes[size].touchHeight >= 44);
    assert.ok(buttonTokens.sizes[size].visualHeight <= 46);
    assert.ok(buttonTokens.sizes[size].touchHeight >= buttonTokens.sizes[size].visualHeight);
    assert.equal(resolveButtonWidth('auto', size), undefined);
    assert.equal(resolveButtonWidth('full', size), '100%');
    assert.equal(resolveButtonWidth(160, size), 160);
    assert.equal(resolveButtonWidth(1, size), buttonTokens.sizes[size].touchHeight);
    for (const invalid of [0, -1, NaN, Infinity]) assert.equal(resolveButtonWidth(invalid, size), undefined);
  }
  assert.equal(buttonTokens.sizes.md.visualHeight, 40);
  assert.equal(buttonTokens.sizes.md.touchHeight, 44);
  assert.equal(buttonTokens.sizes.md.horizontalPadding, 12);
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
        const darkRedFill = theme === 'dark' && expected === palette.redBright;
        assert.equal(filled.backgroundColor, darkRedFill ? palette.redStrong : expected);
        assert.equal(filled.foreground, theme === 'dark' && !darkRedFill ? palette.midnight : palette.white);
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

test('toolbar geometry preserves the original compact visuals and appearance roles', () => {
  assert.deepEqual(buttonTokens.toolbar, { visualSize: 36, iconSize: 28, visibleIconSize: 18, compactVisibleIconSize: 16, textHorizontalPadding: 6, endPadding: 16, minimumFontScale: 0.75 });
  for (const theme of ['light', 'dark'] as const) {
    for (const accent of ['green', 'blue', 'violet', 'teal', 'red'] as const) {
      const colors = resolveThemeColors(theme, accent);
      for (const tone of ['accent', 'neutral', 'destructive'] as const) {
        const expected = tone === 'neutral' ? colors.textPrimary : tone === 'destructive' ? colors.destructive : colors.accent;
        assert.deepEqual(resolveToolbarButtonAppearance(colors, tone, false), {
          foreground: expected, backgroundColor: 'transparent', borderColor: colors.backButtonBorder, outlined: true,
        });
      }
      assert.equal(resolveToolbarButtonAppearance(colors, 'neutral', true).foreground, colors.textSecondary);
      for (const tone of ['neutral', 'accent', 'destructive'] as const) {
        const solid = resolveToolbarButtonAppearance(colors, tone, false);
        const liquid = resolveToolbarButtonAppearance(colors, tone, false, true);
        assert.deepEqual(liquid, { ...solid, borderColor: colors.surfaceLiquidBorder });
      }
      assert.equal(resolveToolbarButtonAppearance(colors, 'neutral', true, true).foreground, colors.textSecondary);
    }
  }
  assert.equal(shouldMuteButton(false, true, true), false);
  assert.equal(shouldMuteButton(false, true, false), true);
  assert.equal(shouldMuteButton(false, false, false), false);
  assert.equal(shouldMuteButton(true, false, false), true);
  assert.equal(isButtonBlocked(true, false), true);
});
