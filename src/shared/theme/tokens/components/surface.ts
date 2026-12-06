import { size } from '../primitive/values';
import { layout, radius } from '../foundation/geometry';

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
