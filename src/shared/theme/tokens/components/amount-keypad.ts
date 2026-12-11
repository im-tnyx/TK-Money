import { size } from '../primitive/values';
import { radius } from '../foundation/geometry';
import { amountKeypadPalette } from '../foundation/palette';
import { fontSize, fontWeight } from '../typography/scales';

/** Native-like dock geometry is separate from normal form and button tokens. */
export const amountKeypadTokens = {
  appearance: amountKeypadPalette,
  keyHeight: size.dp48,
  keyRadius: radius.md,
  dockRadius: radius.xl,
  gap: size.dp6,
  horizontalPadding: size.dp6,
  topPadding: size.dp16,
  bottomPadding: size.dp8,
  iconSize: size.dp28,
  keyLabel: { fontSize: fontSize.sp24, fontWeight: fontWeight.w400 },
  touchSlop: size.dp8,
  maxViewportFraction: 0.62,
} as const;
