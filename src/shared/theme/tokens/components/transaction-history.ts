import { size } from '../primitive/values';
import { layout, radius, spacing } from '../foundation/geometry';

/** Dense history layout; leave the existing settings row densities unchanged. */
export const transactionHistoryTokens = {
  summary: { minHeight: size.dp48, paddingVertical: size.dp6, labelGap: size.dp2 },
  accountCard: { horizontalPadding: spacing.md, columnGap: size.dp4, trackHeight: size.dp6, reminderMinHeight: size.dp46 },
  header: {
    minHeight: size.dp40,
    paddingVertical: size.dp6,
    paddingHorizontal: layout.cardHorizontalPadding,
    gap: size.dp4,
  },
  cardBottomPadding: size.dp4,
  leading: { size: size.dp36, iconSize: size.dp20, radius: radius.full },
  row: {
    minHeight: size.dp48,
    paddingVertical: size.dp4,
    paddingHorizontal: layout.cardHorizontalPadding,
  },
} as const;
