import { size } from '../primitive/values';
import { radius, spacing, selectionBorder } from '../foundation/geometry';
import { fontSize, fontWeight } from '../typography/scales';

/** One minimum height for every InputField variant; text can grow for accessibility. */
const inputMinHeight = size.dp46;

/** Native input geometry and explicitly selected content insets. */
export const inputTokens = {
  plain: { minHeight: inputMinHeight },
  outline: { minHeight: inputMinHeight, borderWidth: selectionBorder.unselected, borderRadius: radius.xl },
  padding: {
    // Zero overrides native default TextInput padding, independently of variant.
    none: { paddingHorizontal: 0, paddingVertical: 0 },
    inset: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  },
  displayName: { fontSize: fontSize.sp24, fontWeight: fontWeight.w600 },
  displayAmount: { fontSize: fontSize.sp24, fontWeight: fontWeight.w400 },
} as const;
