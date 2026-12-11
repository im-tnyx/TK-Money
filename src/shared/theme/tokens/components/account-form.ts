import { size } from '../primitive/values';
import { layout, radius, spacing, selectionBorder } from '../foundation/geometry';

export const accountFormTokens = {
  rowMinHeight: size.dp46, touchSize: size.dp44, amountInputMinWidth: size.dp88,
  fieldValueMinHeight: size.dp56, captionMinHeight: size.dp16,
  fieldGap: 0, sectionGap: spacing.sm, rowGap: spacing.sm, verticalPadding: spacing.lg,
  horizontalPadding: layout.screenHorizontalPadding, topPadding: spacing.sm,
  calculatedValues: { rowGap: spacing.lg, trackHeight: size.dp3, trackRadius: radius.full },
  leading: { iconSize: size.dp20, slotWidth: size.dp24, columnGap: spacing.lg, labelInset: size.dp24 + spacing.lg, fieldGap: size.dp2 },
  paymentMode: { disclosureIconSize: size.dp32, disclosureGap: size.dp6, editorGap: spacing.lg, choiceGap: size.dp4, choiceVisualHeight: size.dp32, choicePadding: size.dp2, choiceLabelMinimumFontScale: 0.85, choiceFlex: { debitCard: 1.25, upi: 0.75, cheque: 1, internetBanking: 1.4 }, addButtonWidth: size.dp44 + size.dp24, menuVisualSize: size.dp28, menuIconSize: size.dp16, listGap: size.dp4 },
  date: { gridGap: size.dp4, dayRadius: radius.md, dayBorderWidth: selectionBorder.unselected, selectedDayBorderWidth: selectionBorder.selected, dayPadding: size.dp4, dayMinWidth: size.dp36, dayMinHeight: size.dp40, maxColumns: 8, periodColumns: 3, yearPageSize: 12, periodMinWidth: size.dp56, periodLabelWidthEm: 2.8, dayLabelWidthEm: 1.35, rowLabelHeightEm: 1.5, iconSize: size.dp20, arrowIconSize: size.dp24, arrowInset: size.dp2, modeVisualSize: size.dp32, modeRadius: radius.full, swipeCaptureDistance: size.dp12, swipeSettleMs: 200, swipeReturnMs: 160, navigationGap: size.dp4, navigationLabelMinimumFontScale: 0.75, navigationFlex: 1 },
} as const;

export const currencySelectorTokens = {
  iconSize: size.dp32, touchSize: size.dp44, radius: radius.full,
  borderWidth: selectionBorder.unselected, selectedBorderWidth: selectionBorder.selected, gap: 0, labelGap: size.dp2,
} as const;
