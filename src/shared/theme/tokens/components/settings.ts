import { opacity, size } from '../primitive/values';
import { radius, spacing } from '../foundation/geometry';
import { lineHeight } from '../typography/scales';

/** Settings row metrics shared by the More hub and Currency cards/selection sheets. */
export const settingsRow = {
  minHeight: size.dp56,
  paddingVertical: size.dp14,
  compactPaddingVertical: size.dp10,
  selectionPaddingVertical: spacing.md,
  columnGap: spacing.md,
  labelGap: size.dp3,
  compactLabelGap: size.dp2,
} as const;

/** Additional shared row adornment and feedback metrics; row layout remains settingsRow. */
export const selectionRowTokens = {
  chevronSize: size.dp7,
  chevronStroke: size.dp2,
  symbolWidth: size.dp22,
  dimOpacity: opacity.opacity65,
  pressedOpacity: opacity.opacity75,
} as const;

export const disclosureTokens = { size: size.dp16, compactSize: size.dp12, stroke: size.dp2 } as const;

/** Compact destructive reveal action; the full row slot is the touch target. */
export const swipeAction = { circleSize: size.dp36, iconSize: size.dp20, labelGap: size.dp2, labelLineHeight: lineHeight.sp14, cardGap: spacing.sm } as const;

/** Existing compact settings presentation roles. Values intentionally preserve the rendered layouts. */
export const settingsLayoutTokens = {
  sectionHeadingInset: size.dp4,
  screenTopGap: spacing.lg,
  screenBottomGap: size.dp20,
  sectionGap: size.dp10,
  previewPadding: size.dp24,
  previewGap: spacing.sm,
  referenceMiddleWidth: size.dp24,
  messageGap: size.dp4,
  retryMinHeight: size.dp48,
  accentDotSize: size.dp12,
  accentDotRadius: size.dp6,
  optionGroupGap: spacing.sm,
  optionContentGap: spacing.lg,
  swatchMinWidth: size.dp48,
  swatchMinHeight: size.dp62,
  swatchGap: size.dp4,
  swatchRingSize: size.dp42,
  swatchRingRadius: radius.xl,
  swatchSize: size.dp32,
  swatchRadius: size.dp16,
  optionMutedOpacity: opacity.opacity60,
  referenceCaptionMinimumFontScale: 0.7,
  referenceAmountMinimumFontScale: 0.5,
} as const;
