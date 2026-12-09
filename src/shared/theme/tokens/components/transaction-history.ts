import { size } from '../primitive/values';
import { spacing } from '../foundation/geometry';

/** Dense history layout; leave the existing settings row densities unchanged. */
export const transactionHistoryTokens = {
  summary: { minHeight: size.dp48, paddingVertical: size.dp6, labelGap: size.dp2 },
  accountCard: { columnGap: size.dp4, trackHeight: size.dp6, reminderMinHeight: size.dp46 },
  header: {
    minHeight: size.dp40,
    paddingVertical: size.dp6,
    paddingHorizontal: spacing.md,
    gap: size.dp4,
  },
  row: {
    minHeight: size.dp48,
    paddingVertical: size.dp4,
  },
} as const;
