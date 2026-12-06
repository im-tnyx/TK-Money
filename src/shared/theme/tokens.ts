import type { TextStyle } from 'react-native';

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
    surfaceGlassFallback: 'rgba(240, 247, 250, 0.54)',
    surfaceLiquidSheet: 'rgba(240, 247, 250, 0.88)',
    surfaceGlassCard: palette.paleBlueCardTint,
    surfaceLiquidBorder: 'rgba(70, 85, 95, 0.16)',
    sheetBackdropSolid: 'rgba(0, 0, 0, 0.4)',
    sheetBackdropLiquid: 'rgba(0, 0, 0, 0.22)',
    toggleThumbOn: palette.white,
    toggleThumbOff: palette.ink,
    surfaceBorder: palette.sageOutline,
    backButtonBorder: 'rgba(20, 54, 42, 0.12)',
    textPrimary: palette.ink,
    textSecondary: palette.pine,
    destructive: palette.redStrong,
    onDestructive: palette.white,
  },
  dark: {
    canvas: palette.midnight,
    surface: palette.slate,
    surfaceGlass: palette.steelTint,
    surfaceGlassFallback: 'rgba(35, 44, 54, 0.40)',
    surfaceLiquidSheet: 'rgba(20, 28, 38, 0.86)',
    surfaceGlassCard: palette.steelCardTint,
    surfaceLiquidBorder: 'rgba(160, 175, 190, 0.18)',
    sheetBackdropSolid: 'rgba(0, 0, 0, 0.4)',
    sheetBackdropLiquid: 'rgba(0, 0, 0, 0.22)',
    toggleThumbOn: palette.midnight,
    toggleThumbOff: palette.white,
    surfaceBorder: palette.steelOutline,
    backButtonBorder: 'rgba(240, 246, 252, 0.14)',
    textPrimary: palette.moonlight,
    textSecondary: palette.silver,
    destructive: palette.redBright,
    onDestructive: palette.white,
  },
} as const;

export function resolveThemeColors(theme: ResolvedTheme, accentColor: AccentColor) {
  return { ...themeColors[theme], ...accentPalette[accentColor][theme] };
}

/** Semantic radius roles alias governed physical values, not feature-local geometry. */
export const radius = {
  xl: size.dp24,
  full: size.dp999,
} as const;

export const surfaceShape = {
  cornerRadius: radius.xl,
} as const;

/** One governed pill chassis for every standalone action variant. */
export const buttonTokens = {
  radius: radius.full,
  contentGap: size.dp8,
  verticalPadding: size.dp8,
  mutedOpacity: 0.65,
  sizes: {
    sm: { minHeight: size.dp44, horizontalPadding: size.dp12, iconSize: size.dp16 },
    md: { minHeight: size.dp48, horizontalPadding: size.dp12, iconSize: size.dp20 },
    lg: { minHeight: size.dp56, horizontalPadding: size.dp16, iconSize: size.dp24 },
  },
} as const;

export const bottomNavigation = {
  height: size.dp50,
  iconSize: size.dp24,
} as const;

/** Shared horizontal content gutters; keep edge-to-edge surfaces and safe areas separate. */
export const layout = {
  screenHorizontalPadding: size.dp16,
  sheetHorizontalPadding: size.dp16,
  cardHorizontalPadding: size.dp16,
} as const;

/** Sheets keep the same gutter inside each device safe-area edge as screens. */
export function resolveSheetHorizontalPadding(insets: { left: number; right: number }) {
  return {
    paddingLeft: insets.left + layout.sheetHorizontalPadding,
    paddingRight: insets.right + layout.sheetHorizontalPadding,
  };
}

/** Settings row metrics shared by the More hub and Currency cards/selection sheets. */
export const settingsRow = {
  minHeight: 56,
  paddingVertical: 14,
  compactPaddingVertical: 10,
  selectionPaddingVertical: 12,
  columnGap: 12,
  labelGap: 3,
  compactLabelGap: 2,
} as const;

/** Compact destructive reveal action; the full row slot is the touch target. */
export const swipeAction = { circleSize: 36, labelGap: 2, labelLineHeight: 14, cardGap: 8 } as const;

export const topBar = {
  height: size.dp50,
  backButtonSize: 36,
  backIconSize: size.dp20,
  textActionSideWidth: 88,
  sidePadding: layout.screenHorizontalPadding,
} as const;

export const typographyTokens = {
  brandTitle: {
    fontSize: size.dp32,
    fontWeight: '700',
    textAlign: 'center',
  },
  // The first two roles are ready for future finance views; they do not format money.
  displayBalance: { fontSize: size.dp32, fontWeight: '700', fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] },
  financialAmount: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] },
  screenTitle: (platform: 'ios' | 'android') => ({ fontSize: platform === 'ios' ? 17 : 20, fontWeight: platform === 'ios' ? '600' as const : '500' as const }),
  sheetTitle: { fontSize: 18, fontWeight: '600' },
  sectionHeading: { fontSize: 14, fontWeight: '700' },
  body: { fontSize: 16, fontWeight: '400' },
  bodyEmphasis: { fontSize: 16, fontWeight: '600' },
  secondary: { fontSize: 14, fontWeight: '400' },
  caption: { fontSize: 12, fontWeight: '400' },
  button: { fontSize: 16, fontWeight: '600' },
  navigationLabel: { fontSize: 11, lineHeight: 14, fontWeight: '200' },
  navigationLabelActive: { fontSize: 11, lineHeight: 14, fontWeight: '300' },
} as const;
