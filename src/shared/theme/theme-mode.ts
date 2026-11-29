import { palette } from './palette';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export const themeColors = {
  light: { canvas: palette.paper, textPrimary: palette.ink },
  dark: { canvas: palette.midnight, textPrimary: palette.moonlight },
} as const;

export function parseThemeMode(value: string | null): ThemeMode {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function resolveThemeMode(
  mode: ThemeMode,
  systemScheme: 'light' | 'dark' | null | undefined,
): ResolvedTheme {
  return mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
}
