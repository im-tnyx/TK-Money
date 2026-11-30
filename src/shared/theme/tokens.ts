import { palette } from './palette';
import { size } from './primitives';

/** Semantic colors are selected by the resolved appearance mode. */
export const themeColors = {
  light: {
    canvas: palette.paper,
    surface: palette.mist,
    surfaceTinted: palette.sage,
    surfaceGlass: palette.paleBlueTint,
    surfaceGlassCard: palette.paleBlueCardTint,
    surfaceGlassBackdrop: palette.paleBlue,
    surfaceBorder: palette.sageOutline,
    textPrimary: palette.ink,
    textSecondary: palette.pine,
  },
  dark: {
    canvas: palette.midnight,
    surface: palette.slate,
    surfaceTinted: palette.forest,
    surfaceGlass: palette.steelTint,
    surfaceGlassCard: palette.steelCardTint,
    surfaceGlassBackdrop: palette.steel,
    surfaceBorder: palette.steelOutline,
    textPrimary: palette.moonlight,
    textSecondary: palette.silver,
  },
} as const;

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
