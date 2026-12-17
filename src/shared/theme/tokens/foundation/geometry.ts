import { size } from '../primitive/values';

/** Semantic spacing and radius are independent roles over exact physical values. */
export const spacing = {
  sm: size.dp8,
  md: size.dp12,
  lg: size.dp16,
} as const;

/** Selection outlines are the explicit exception to integer physical size primitives. */
export const selectionBorder = {
  unselected: 0.5,
  selected: size.dp1,
} as const;

/** Icon roles are stable across feature screens; no caller-local sizes. */
export const iconTokens = {
  settingsRow: size.dp24,
  sheetRadio: size.dp22,
  swatchCheck: size.dp16,
  emptyState: size.dp48,
  backupSummary: size.dp64,
} as const;

/** Semantic radius roles alias governed physical values, not feature-local geometry. */
export const radius = {
  md: size.dp12,
  xl: size.dp24,
  full: size.dp999,
} as const;

/** Shared horizontal content gutters; keep edge-to-edge surfaces and safe areas separate. */
export const layout = {
  screenHorizontalPadding: spacing.lg,
  sheetHorizontalPadding: spacing.lg,
  cardHorizontalPadding: spacing.lg,
} as const;

/** Sheets keep the same gutter inside each device safe-area edge as screens. */
export function resolveSheetHorizontalPadding(insets: { left: number; right: number }) {
  return {
    paddingLeft: insets.left + layout.sheetHorizontalPadding,
    paddingRight: insets.right + layout.sheetHorizontalPadding,
  };
}
