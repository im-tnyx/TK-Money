import type { AccentColor } from '../../accent-color';
import type { ResolvedTheme } from '../../theme-mode';
import { accentPalette, palette, surfacePalette } from '../foundation/palette';

/** Semantic colors are selected by the resolved appearance mode. */
export const themeColors = {
  light: {
    canvas: palette.paper,
    surface: palette.mist,
    surfaceGlass: palette.paleBlueTint,
    surfaceGlassFallback: surfacePalette.frostAlpha54,
    surfaceLiquidSheet: surfacePalette.frostAlpha88,
    surfaceGlassCard: palette.paleBlueCardTint,
    surfaceLiquidBorder: surfacePalette.grayAlpha16,
    sheetBackdropSolid: surfacePalette.blackAlpha40,
    sheetBackdropLiquid: surfacePalette.blackAlpha22,
    toggleThumbOn: palette.white,
    toggleThumbOff: palette.ink,
    surfaceBorder: palette.sageOutline,
    backButtonBorder: surfacePalette.inkAlpha12,
    textPrimary: palette.ink,
    textSecondary: palette.pine,
    transactionDeposit: accentPalette.blue.light.accent,
    loanPrincipalProgress: accentPalette.green.light.accent,
    creditUtilisationOnTrack: accentPalette.green.light.accent,
    creditUtilisationUtilised: '#8A5300',
    destructive: palette.redStrong,
    destructivePressed: palette.redPressed,
    destructiveSurface: surfacePalette.redLightTint,
    onDestructive: palette.white,
  },
  dark: {
    canvas: palette.midnight,
    surface: palette.slate,
    surfaceGlass: palette.steelTint,
    surfaceGlassFallback: surfacePalette.slateAlpha40,
    surfaceLiquidSheet: surfacePalette.midnightAlpha86,
    surfaceGlassCard: palette.steelCardTint,
    surfaceLiquidBorder: surfacePalette.silverAlpha18,
    sheetBackdropSolid: surfacePalette.blackAlpha40,
    sheetBackdropLiquid: surfacePalette.blackAlpha22,
    toggleThumbOn: palette.midnight,
    toggleThumbOff: palette.white,
    surfaceBorder: palette.steelOutline,
    backButtonBorder: surfacePalette.moonlightAlpha14,
    textPrimary: palette.moonlight,
    textSecondary: palette.silver,
    transactionDeposit: accentPalette.blue.dark.accent,
    loanPrincipalProgress: accentPalette.green.dark.accent,
    creditUtilisationOnTrack: accentPalette.green.dark.accent,
    creditUtilisationUtilised: '#FFCA72',
    destructive: palette.redBright,
    destructivePressed: palette.redPressed,
    destructiveSurface: surfacePalette.redDarkTint,
    onDestructive: palette.white,
  },
} as const;

export function resolveThemeColors(theme: ResolvedTheme, accentColor: AccentColor) {
  return { ...themeColors[theme], ...accentPalette[accentColor][theme] };
}
