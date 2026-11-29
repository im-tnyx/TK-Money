import { palette } from './palette';
import { size } from './primitives';

/** Semantic colors are selected by the resolved appearance mode. */
export const themeColors = {
  light: { canvas: palette.paper, textPrimary: palette.ink },
  dark: { canvas: palette.midnight, textPrimary: palette.moonlight },
} as const;

export const typographyTokens = {
  brandTitle: {
    fontSize: size.dp32,
    fontWeight: '700',
    textAlign: 'center',
  },
} as const;
