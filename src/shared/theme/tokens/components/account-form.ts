import { size } from '../primitive/values';
import { layout, radius, spacing } from '../foundation/geometry';

export const accountFormTokens = {
  rowMinHeight: size.dp46, touchSize: size.dp44, amountInputMinWidth: size.dp88,
  fieldValueMinHeight: size.dp56, captionMinHeight: size.dp16,
  fieldGap: 0, sectionGap: spacing.sm, rowGap: spacing.sm, verticalPadding: spacing.lg,
  horizontalPadding: layout.screenHorizontalPadding, topPadding: spacing.sm,
  leading: { iconSize: size.dp20, slotWidth: size.dp24, columnGap: spacing.lg, labelInset: size.dp24 + spacing.lg, fieldGap: size.dp2 },
  paymentMode: { editorGap: spacing.lg, choiceGap: size.dp4, choiceVisualHeight: size.dp32, choicePadding: size.dp2, choiceLabelMinimumFontScale: 0.85, choiceFlex: { debitCard: 1.25, upi: 0.75, cheque: 1, internetBanking: 1.4 }, addButtonWidth: size.dp44 + size.dp24, menuVisualSize: size.dp28, menuIconSize: size.dp16, menuCardMaxWidth: size.dp88 + size.dp56, menuPadding: spacing.md, menuAnchorGap: size.dp4, menuEdgeGap: size.dp8, listGap: size.dp4 },
  date: { gridGap: size.dp4, dayRadius: radius.md, dayBorderWidth: size.dp1, selectedDayBorderWidth: size.dp2, dayPadding: size.dp4, dayBasis: '13%' as const, iconSize: size.dp20, swipeCaptureDistance: size.dp12, navigationGap: size.dp4, navigationLabelMinimumFontScale: 0.75, monthFlex: 1.35, yearFlex: 1 },
} as const;

export const currencySelectorTokens = {
  iconSize: size.dp32, touchSize: size.dp44, radius: radius.full,
  borderWidth: size.dp1, selectedBorderWidth: size.dp2, gap: size.dp4, labelGap: size.dp2,
} as const;
