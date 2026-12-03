import type { AccentColor } from './accent-color';
import { accentPalette, palette } from './palette';
import { size } from './primitives';
import type { ResolvedTheme } from './theme-mode';

/** Semantic colors are selected by the resolved appearance mode. */
export const themeColors = {
  light: {
    canvas: palette.paper,
    surface: palette.mist,
    surfaceGlass: palette.paleBlueTint,
    surfaceGlassCard: palette.paleBlueCardTint,
    surfaceGlassBackdrop: palette.paleBlue,
    surfaceBorder: palette.sageOutline,
    backButtonSurface: 'rgba(20, 54, 42, 0.07)',
    backButtonBorder: 'rgba(20, 54, 42, 0.12)',
    textPrimary: palette.ink,
    textSecondary: palette.pine,
  },
  dark: {
    canvas: palette.midnight,
    surface: palette.slate,
    surfaceGlass: palette.steelTint,
    surfaceGlassCard: palette.steelCardTint,
    surfaceGlassBackdrop: palette.steel,
    surfaceBorder: palette.steelOutline,
    backButtonSurface: 'rgba(240, 246, 252, 0.10)',
    backButtonBorder: 'rgba(240, 246, 252, 0.14)',
    textPrimary: palette.moonlight,
    textSecondary: palette.silver,
  },
} as const;

export function resolveThemeColors(theme: ResolvedTheme, accentColor: AccentColor) {
  return { ...themeColors[theme], ...accentPalette[accentColor][theme] };
}

export const bottomNavigation = {
  height: size.dp50,
  iconSize: size.dp24,
} as const;

export const topBar = {
  height: size.dp50,
} as const;

export const typographyTokens = {
  brandTitle: {
    fontSize: size.dp32,
    fontWeight: '700',
    textAlign: 'center',
  },
} as const;
