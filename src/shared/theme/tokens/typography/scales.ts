/** Existing physical text dimensions and weights; not interchangeable with layout dp. */
export const fontSize = {
  sp11: 11, sp12: 12, sp14: 14, sp16: 16,
  sp17: 17, sp18: 18, sp20: 20, sp24: 24, sp32: 32,
} as const;

export const fontWeight = {
  w200: '200', w300: '300', w400: '400',
  w500: '500', w600: '600', w700: '700',
} as const;

export const lineHeight = { sp14: 14 } as const;
