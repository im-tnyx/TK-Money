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
    surfaceGlassAmbient: 'linear-gradient(125deg, rgba(240,248,255,0.32), rgba(144,194,225,0.18), rgba(231,179,174,0.12))',
    surfaceGlassSheen: 'linear-gradient(115deg, rgba(255,255,255,0.20), rgba(170,211,230,0.06), rgba(226,191,201,0.12))',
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
    surfaceGlassAmbient: 'linear-gradient(125deg, rgba(100,111,132,0.18), rgba(38,48,65,0.12), rgba(133,87,78,0.18))',
    surfaceGlassSheen: 'linear-gradient(115deg, rgba(126,135,148,0.16), rgba(31,45,58,0.02), rgba(124,83,88,0.10))',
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
