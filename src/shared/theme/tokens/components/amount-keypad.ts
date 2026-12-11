import { size } from '../primitive/values';
import { radius } from '../foundation/geometry';

/** Docked calculator keys, independent of ordinary form/button geometry. */
export const amountKeypadTokens = {
  keyHeight: size.dp48,
  keyRadius: radius.md,
  gap: size.dp4,
  padding: size.dp4,
  headerHeight: size.dp44,
  headerPadding: size.dp12,
  iconSize: size.dp24,
  maxViewportFraction: 0.62,
} as const;
