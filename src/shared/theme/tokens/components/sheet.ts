import { opacity, size } from '../primitive/values';
import { radius, spacing } from '../foundation/geometry';
import { settingsRow } from './settings';

/** Geometry of the existing bottom-attached native Modal surfaces. */
export const sheetTokens = {
  radius: radius.xl,
  maxHeight: '85%',
  topClearance: spacing.lg,
  minimumBottomInset: spacing.sm,
  keyboardBottomGap: spacing.lg,
  headerMinHeight: settingsRow.minHeight,
  headerGaps: { compact: settingsRow.columnGap, standard: spacing.lg },
  actionMinSize: size.dp48,
  contentGaps: { none: 0, standard: spacing.sm, roomy: spacing.md },
  contentBottomPadding: 0,
  footerGap: spacing.sm,
  roomyFooterGap: spacing.md,
  pressedOpacity: opacity.opacity65,
} as const;
