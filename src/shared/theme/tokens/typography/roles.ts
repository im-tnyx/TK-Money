import type { TextStyle } from 'react-native';
import { fontSize, fontWeight, lineHeight } from './scales';

export const typographyTokens = {
  brandTitle: {
    fontSize: fontSize.sp32,
    fontWeight: fontWeight.w700,
    textAlign: 'center',
  },
  // The first two roles are ready for future finance views; they do not format money.
  displayBalance: { fontSize: fontSize.sp32, fontWeight: fontWeight.w700, fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] },
  compactBalance: { fontSize: fontSize.sp24, fontWeight: fontWeight.w700, fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] },
  // Currency glyphs remain text and can auto-fit multi-character units in their fixed slots.
  currencySymbol: { fontSize: fontSize.sp24, fontWeight: fontWeight.w600 },
  accountCurrencySymbol: { fontSize: fontSize.sp24, fontWeight: fontWeight.w600 },
  currencyChoiceSymbol: { fontSize: fontSize.sp20, fontWeight: fontWeight.w600 },
  financialAmount: { fontSize: fontSize.sp16, fontWeight: fontWeight.w600, fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] },
  screenTitle: (platform: 'ios' | 'android') => ({ fontSize: platform === 'ios' ? fontSize.sp17 : fontSize.sp20, fontWeight: platform === 'ios' ? fontWeight.w600 : fontWeight.w500 }),
  sheetTitle: { fontSize: fontSize.sp18, fontWeight: fontWeight.w600 },
  sectionHeading: { fontSize: fontSize.sp14, fontWeight: fontWeight.w700 },
  body: { fontSize: fontSize.sp16, fontWeight: fontWeight.w400 },
  bodyEmphasis: { fontSize: fontSize.sp16, fontWeight: fontWeight.w600 },
  secondary: { fontSize: fontSize.sp14, fontWeight: fontWeight.w400 },
  caption: { fontSize: fontSize.sp12, fontWeight: fontWeight.w400 },
  button: { fontSize: fontSize.sp16, fontWeight: fontWeight.w600 },
  navigationLabel: { fontSize: fontSize.sp11, lineHeight: lineHeight.sp14, fontWeight: fontWeight.w200 },
  navigationLabelActive: { fontSize: fontSize.sp11, lineHeight: lineHeight.sp14, fontWeight: fontWeight.w300 },
} as const;
