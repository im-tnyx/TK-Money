export const palette = {
  ink: '#14362A',
  paper: '#F5FAF7',
  mist: '#E7F0EA',
  pine: '#456155',
  sage: '#D6EBDF',
  paleBlue: '#D8EAF4',
  paleBlueTint: 'rgba(224, 241, 250, 0.82)',
  paleBlueCardTint: 'rgba(224, 241, 250, 0.92)',
  sageOutline: '#96AC9F',
  midnight: '#0D1117',
  moonlight: '#F0F6FC',
  slate: '#1A222C',
  silver: '#ABB9C8',
  forest: '#183126',
  steel: '#284658',
  steelTint: 'rgba(22, 41, 56, 0.86)',
  steelCardTint: 'rgba(22, 41, 56, 0.94)',
  steelOutline: '#53687A',
} as const;

export const accentPalette = {
  green: {
    light: { accent: '#1B553C', surfaceTinted: palette.sage },
    dark: { accent: '#9CDBBC', surfaceTinted: palette.forest },
  },
  blue: {
    light: { accent: '#174F89', surfaceTinted: '#DCEAF8' },
    dark: { accent: '#AACFFF', surfaceTinted: '#1A3049' },
  },
  violet: {
    light: { accent: '#613A82', surfaceTinted: '#ECE2F6' },
    dark: { accent: '#D9BBFF', surfaceTinted: '#302340' },
  },
  teal: {
    light: { accent: '#105457', surfaceTinted: '#D6EEED' },
    dark: { accent: '#85DCD7', surfaceTinted: '#173537' },
  },
  red: {
    light: { accent: '#8C2949', surfaceTinted: '#F6E2E8' },
    dark: { accent: '#FFB4C9', surfaceTinted: '#402630' },
  },
} as const;
