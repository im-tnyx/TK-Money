import assert from 'node:assert/strict';
import test from 'node:test';

import { accentOptions } from '../../src/shared/theme/accent-color';
import { resolveThemeColors } from '../../src/shared/theme/tokens';

function luminance(hex: string) {
  const channels = [1, 3, 5].map((index) => {
    const value = Number.parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('toggle thumb and track meet 3:1 in every theme, accent and state', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const accent of accentOptions) {
      const colors = resolveThemeColors(theme, accent);
      for (const [state, thumb, track] of [
        ['On', colors.toggleThumbOn, colors.accent],
        ['Off', colors.toggleThumbOff, colors.surfaceBorder],
      ] as const) {
        const ratio = contrast(thumb, track);
        assert.ok(ratio >= 3, `${theme} ${accent} ${state}: ${ratio.toFixed(2)}:1`);
      }
    }
  }
});

test('destructive foreground is independent of the selected accent and meets 3:1 on base icon surfaces', () => {
  for (const theme of ['light', 'dark'] as const) {
    const expected = resolveThemeColors(theme, 'red').accent;
    for (const accent of accentOptions) {
      const colors = resolveThemeColors(theme, accent);
      assert.equal(colors.destructive, expected);
      for (const background of [colors.canvas, colors.surface]) {
        assert.ok(contrast(colors.destructive, background) >= 3, theme + ' ' + accent);
      }
    }
  }
});

test('destructive action icon meets 3:1 on its filled surface', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const accent of accentOptions) {
      const colors = resolveThemeColors(theme, accent);
      assert.ok(contrast(colors.onDestructive, colors.destructive) >= 3, theme + ' ' + accent);
    }
  }
});

test('the On check uses accent ink with at least 3:1 contrast against the thumb', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const accent of accentOptions) {
      const colors = resolveThemeColors(theme, accent);
      assert.ok(contrast(colors.accent, colors.toggleThumbOn) >= 3, theme + ' ' + accent);
    }
  }
});
