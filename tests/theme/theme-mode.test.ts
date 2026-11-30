import assert from 'node:assert/strict';
import test from 'node:test';

import { parseSurfaceStyle, resolveSurfaceStyle } from '../../src/shared/theme/surface-style';
import { parseThemeMode, resolveThemeMode } from '../../src/shared/theme/theme-mode';
import { themeColors } from '../../src/shared/theme/tokens';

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
