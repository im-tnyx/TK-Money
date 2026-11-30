import assert from 'node:assert/strict';
import test from 'node:test';

import { accentOptions, parseAccentColor } from '../../src/shared/theme/accent-color';
import { parseSurfaceStyle, resolveSurfaceStyle } from '../../src/shared/theme/surface-style';
import { parseThemeMode, resolveThemeMode } from '../../src/shared/theme/theme-mode';
import { resolveThemeColors, themeColors } from '../../src/shared/theme/tokens';

test('system theme follows the operating system', () => {
  assert.equal(resolveThemeMode('system', 'light'), 'light');
  assert.equal(resolveThemeMode('system', 'dark'), 'dark');
  assert.equal(resolveThemeMode('system', null), 'light');
});

test('explicit theme selection overrides the operating system', () => {
  assert.equal(resolveThemeMode('light', 'dark'), 'light');
  assert.equal(resolveThemeMode('dark', 'light'), 'dark');
});

test('unknown persisted values safely select system mode', () => {
  assert.equal(parseThemeMode('dark'), 'dark');
  assert.equal(parseThemeMode('light'), 'light');
  assert.equal(parseThemeMode('unknown'), 'system');
  assert.equal(parseThemeMode(null), 'system');
});

test('light and dark themes expose separate readable roles', () => {
  assert.notEqual(themeColors.light.canvas, themeColors.dark.canvas);
  assert.notEqual(themeColors.light.textPrimary, themeColors.dark.textPrimary);
});

test('surface preferences default to Solid and restore saved styles', () => {
  assert.equal(parseSurfaceStyle('solid'), 'solid');
  assert.equal(parseSurfaceStyle('tinted'), 'tinted');
  assert.equal(parseSurfaceStyle('glass'), 'glass');
  assert.equal(parseSurfaceStyle(null), 'solid');
  assert.equal(parseSurfaceStyle('unknown'), 'solid');
});

test('Glass uses a Solid surface when blur is unavailable', () => {
  assert.equal(resolveSurfaceStyle('glass', false), 'solid');
  assert.equal(resolveSurfaceStyle('glass', true), 'glass');
  assert.equal(resolveSurfaceStyle('tinted', false), 'tinted');
  assert.equal(resolveSurfaceStyle('solid', true), 'solid');
});

test('accent preferences restore all five options and default to Green', () => {
  for (const accent of accentOptions) assert.equal(parseAccentColor(accent), accent);
  assert.equal(parseAccentColor(null), 'green');
  assert.equal(parseAccentColor('unknown'), 'green');
});

function rgb(hex: string) {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

function luminance(channels: number[]) {
  const [red, green, blue] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test('each accent has at least 4.5:1 contrast on its Light and Dark surfaces', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const accent of accentOptions) {
      const colors = resolveThemeColors(theme, accent);
      const [red, green, blue, opacity] = colors.surfaceGlass.slice(5, -1).split(',').map(Number);
      // Use the least favorable Glass backdrop for each theme.
      const backdrop = theme === 'light' ? 0 : 255;
      const glass = [red, green, blue].map((channel) => channel * opacity + backdrop * (1 - opacity));
      const foreground = luminance(rgb(colors.accent));
      const surfaces = [
        ['canvas', rgb(colors.canvas)],
        ['solid', rgb(colors.surface)],
        ['tinted', rgb(colors.surfaceTinted)],
        ['glass', glass],
      ] as const;
      for (const [surface, channels] of surfaces) {
        const background = luminance(channels);
        const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        assert.ok(ratio >= 4.5, `${theme} ${accent} on ${surface}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
});
