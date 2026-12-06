import { opacity, size } from '../primitive/values';
import { radius, spacing } from '../foundation/geometry';

/** One governed pill chassis for every standalone action variant. */
export const buttonTokens = {
  radius: radius.full,
  contentGap: spacing.sm,
  verticalPadding: spacing.sm,
  mutedOpacity: opacity.opacity65,
  sizes: {
    sm: { minHeight: size.dp44, horizontalPadding: spacing.md, iconSize: size.dp16 },
    md: { minHeight: size.dp48, horizontalPadding: spacing.md, iconSize: size.dp20 },
    lg: { minHeight: size.dp56, horizontalPadding: spacing.lg, iconSize: size.dp24 },
  },
} as const;
