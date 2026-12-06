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
