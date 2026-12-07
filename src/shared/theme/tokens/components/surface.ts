import { opacity, size } from '../primitive/values';
import { layout, radius, spacing } from '../foundation/geometry';

export const surfaceShape = {
  cornerRadius: radius.xl,
} as const;

/** The two existing card compositions; children own row padding and interactions. */
export const cardTokens = {
  radius: surfaceShape.cornerRadius,
  layouts: {
    rows: { padding: 0, gap: 0 },
    content: { padding: layout.cardHorizontalPadding, gap: size.dp24 },
  },
} as const;

/** Shared floating action menu geometry, not feature-owned. */
export const popupTokens = {
  maxWidth: size.dp88 + size.dp56,
  radius: surfaceShape.cornerRadius,
  anchorGap: size.dp4,
  edgeGap: spacing.sm,
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.sm,
  actionMinHeight: size.dp44,
  actionGap: spacing.sm,
  iconSize: size.dp20,
  mutedOpacity: opacity.opacity65,
} as const;

/** Expo blur parameters are dimensionless material settings, not dp. */
export const surfaceMaterialTokens = { blurIntensity: 28, blurReductionFactor: 2 } as const;
