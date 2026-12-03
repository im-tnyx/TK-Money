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
    surfaceGlassFallback: 'rgba(235, 246, 250, 0.74)',
    surfaceGlassCard: palette.paleBlueCardTint,
    surfaceGlassAmbient: 'linear-gradient(125deg, rgba(255,255,255,0.26), rgba(255,255,255,0.08), rgba(255,255,255,0.12))',
    surfaceGlassSheen: 'linear-gradient(115deg, rgba(255,255,255,0.12), rgba(255,255,255,0), rgba(255,255,255,0.04))',
    surfaceGlassRim: 'rgba(255, 255, 255, 0.46)',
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
    surfaceGlassFallback: 'rgba(24, 34, 46, 0.76)',
    surfaceGlassCard: palette.steelCardTint,
    surfaceGlassAmbient: 'linear-gradient(125deg, rgba(255,255,255,0.06), rgba(255,255,255,0.01), rgba(255,255,255,0.025))',
    surfaceGlassSheen: 'linear-gradient(115deg, rgba(255,255,255,0.06), rgba(255,255,255,0), rgba(255,255,255,0.02))',
    surfaceGlassRim: 'rgba(255, 255, 255, 0.20)',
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
