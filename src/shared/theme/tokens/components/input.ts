import { size } from '../primitive/values';
import { radius, spacing } from '../foundation/geometry';
import { fontSize, fontWeight } from '../typography/scales';

/** Existing native input geometries, independent of Button dimensions. */
export const inputTokens = {
  plain: { minHeight: size.dp46, paddingHorizontal: 0, paddingVertical: spacing.sm },
  outline: { minHeight: size.dp48, paddingHorizontal: spacing.md, borderWidth: size.dp1, borderRadius: radius.md },
  // The platform's hairline stroke is resolved by the native component.
  softOutline: { minHeight: size.dp48, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.xl },
  displayName: { fontSize: fontSize.sp24, fontWeight: fontWeight.w600 },
  displayAmount: { fontSize: fontSize.sp24, fontWeight: fontWeight.w400 },
} as const;
