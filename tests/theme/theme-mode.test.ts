import assert from 'node:assert/strict';
import test from 'node:test';

import { accentOptions, parseAccentColor } from '../../src/shared/theme/accent-color';
import { resolveGlassEffect, parseSurfaceStyle, resolveSurfaceStyle, surfaceStyles } from '../../src/shared/theme/surface-style';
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

test('surface preferences offer Solid and Liquid (stored as glass) and migrate legacy Tinted to Solid', () => {
  assert.deepEqual(surfaceStyles, ['solid', 'glass']);
  assert.equal(parseSurfaceStyle('solid'), 'solid');
  assert.equal(parseSurfaceStyle('tinted'), 'solid');
  assert.equal(parseSurfaceStyle('glass'), 'glass');
  assert.equal(parseSurfaceStyle(null), 'solid');
  assert.equal(parseSurfaceStyle('unknown'), 'solid');
});

test('Liquid uses translucent surfaces below Android API 31 and respects iOS Reduce Transparency', () => {
  const olderAndroid = resolveGlassEffect('android', 30, false);
  const newerAndroid = resolveGlassEffect('android', 31, false);
  const reducedIOS = resolveGlassEffect('ios', '18', false);
  assert.equal(olderAndroid, 'translucent');
  assert.equal(newerAndroid, 'native');
  assert.equal(reducedIOS, 'disabled');
  assert.equal(resolveGlassEffect('ios', '18', true), 'native');
  assert.equal(resolveSurfaceStyle('glass', reducedIOS), 'solid');
  for (const effect of [olderAndroid, newerAndroid]) {
    assert.equal(resolveSurfaceStyle('glass', effect), 'glass');
    assert.equal(resolveSurfaceStyle('solid', effect), 'solid');
  }
});

test('accent preferences restore all five options and default to Green', () => {
  for (const accent of accentOptions) assert.equal(parseAccentColor(accent), accent);
  assert.equal(parseAccentColor(null), 'green');
  assert.equal(parseAccentColor('unknown'), 'green');
});

function rgb(hex: string) {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}

test('Red accent stays visibly red in Light and Dark themes', () => {
  for (const theme of ['light', 'dark'] as const) {
    const [red, green, blue] = rgb(resolveThemeColors(theme, 'red').accent);
    assert.ok(red - Math.max(green, blue) >= 100, `${theme} Red accent looks muted or pink`);
  }
});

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
      const foreground = luminance(rgb(colors.accent));
      const surfaces = [
        ['canvas', rgb(colors.canvas)],
        ['solid', rgb(colors.surface)],
      ] as const;
      for (const [surface, channels] of surfaces) {
        const background = luminance(channels);
        const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
        assert.ok(ratio >= 4.5, `${theme} ${accent} on ${surface}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
});
