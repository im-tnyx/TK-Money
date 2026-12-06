import { size } from '../primitive/values';
import { radius, spacing } from '../foundation/geometry';

export const accountFormTokens = {
  rowMinHeight: size.dp46, touchSize: size.dp44, amountInputMinWidth: size.dp88,
  fieldGap: 0, sectionGap: spacing.md, rowGap: spacing.sm, verticalPadding: spacing.lg,
  leading: { iconSize: size.dp24, strokeWidth: size.dp2, columnGap: spacing.lg, labelInset: size.dp24 + spacing.lg, fieldGap: size.dp2 },
  date: { gridGap: spacing.sm, dayRadius: radius.md, dayBorderWidth: size.dp1, dayPadding: size.dp8 / 2, dayBasis: '17%' as const, iconSize: size.dp20 },
} as const;

export const currencySelectorTokens = {
  iconSize: size.dp36, touchSize: size.dp44, radius: radius.full,
  borderWidth: size.dp0_5, selectedBorderWidth: size.dp1_5, gap: spacing.sm, labelGap: size.dp2,
} as const;
