export const palette = {
  white: '#FFFFFF',
  ink: '#14362A',
  paper: '#F5FAF7',
  mist: '#E7F0EA',
  pine: '#456155',
  sage: '#D6EBDF',
  paleBlue: '#D8EAF4',
  paleBlueTint: 'rgba(224, 241, 250, 0.06)',
  paleBlueCardTint: 'rgba(224, 241, 250, 0.14)',
  sageOutline: '#96AC9F',
  midnight: '#0D1117',
  moonlight: '#F0F6FC',
  slate: '#1A222C',
  silver: '#ABB9C8',
  forest: '#183126',
  steel: '#284658',
  steelTint: 'rgba(22, 41, 56, 0.04)',
  steelCardTint: 'rgba(22, 41, 56, 0.12)',
  steelOutline: '#53687A',
  redStrong: '#C62828',
  redBright: '#FF5C5C',
} as const;

export const accentPalette = {
  green: {
    light: { accent: '#1B553C' },
    dark: { accent: '#9CDBBC' },
  },
  blue: {
    light: { accent: '#174F89' },
    dark: { accent: '#AACFFF' },
  },
  violet: {
    light: { accent: '#613A82' },
    dark: { accent: '#D9BBFF' },
  },
  teal: {
    light: { accent: '#105457' },
    dark: { accent: '#85DCD7' },
  },
  red: {
    light: { accent: palette.redStrong },
    dark: { accent: palette.redBright },
  },
} as const;

/** Exact existing translucent colors, kept separate from their semantic usage. */
export const surfacePalette = {
  frostAlpha54: 'rgba(240, 247, 250, 0.54)',
  frostAlpha88: 'rgba(240, 247, 250, 0.88)',
  grayAlpha16: 'rgba(70, 85, 95, 0.16)',
  blackAlpha40: 'rgba(0, 0, 0, 0.4)',
  blackAlpha22: 'rgba(0, 0, 0, 0.22)',
  inkAlpha12: 'rgba(20, 54, 42, 0.12)',
  slateAlpha40: 'rgba(35, 44, 54, 0.40)',
  midnightAlpha86: 'rgba(20, 28, 38, 0.86)',
  silverAlpha18: 'rgba(160, 175, 190, 0.18)',
  moonlightAlpha14: 'rgba(240, 246, 252, 0.14)',
} as const;

/** Native-keyboard-inspired neutral palette, isolated from app canvas colors.
 * The system appearance selects this family even with an app theme override. */
export const amountKeypadPalette = {
  light: { dock: '#D1D3D9', key: '#FFFFFF', operator: '#BBC0C9', foreground: '#17191C', border: '#B7BBC4', error: '#8E1B1B' },
  dark: { dock: '#1F2022', key: '#424345', operator: '#343537', foreground: '#FFFFFF', border: '#37383B', error: '#FF8D8D' },
} as const;
