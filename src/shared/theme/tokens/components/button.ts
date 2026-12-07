import { opacity, size } from '../primitive/values';
import { layout, radius, spacing } from '../foundation/geometry';

/** One governed pill shape, with compact visuals inside accessible touch targets. */
export const buttonTokens = {
  radius: radius.full,
  contentGap: spacing.sm,
  verticalPadding: spacing.sm,
  mutedOpacity: opacity.opacity65,
  toolbar: {
    visualSize: size.dp36,
    iconSize: size.dp28,
    visibleIconSize: size.dp18,
    compactVisibleIconSize: size.dp16,
    textHorizontalPadding: size.dp6,
    endPadding: layout.screenHorizontalPadding,
    minimumFontScale: 0.75,
  },
  compactVerticalPadding: size.dp2,
  compactContentGap: 0,
  compactLeadingPadding: size.dp4,
  sizes: {
    xs: { visualHeight: size.dp32, touchHeight: size.dp44, horizontalPadding: spacing.sm, iconSize: size.dp16 },
    sm: { visualHeight: size.dp36, touchHeight: size.dp44, horizontalPadding: spacing.md, iconSize: size.dp16 },
    md: { visualHeight: size.dp40, touchHeight: size.dp44, horizontalPadding: spacing.md, iconSize: size.dp20 },
    lg: { visualHeight: size.dp46, touchHeight: size.dp46, horizontalPadding: spacing.lg, iconSize: size.dp24 },
  },
} as const;
