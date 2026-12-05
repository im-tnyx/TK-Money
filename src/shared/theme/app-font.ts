import type { TextStyle } from 'react-native';

export const appFonts = ['system', 'inter', 'comfortaa'] as const;
export type AppFont = (typeof appFonts)[number];
export type AppFontWeight = '200' | '300' | '400' | '500' | '600' | '700';

export function parseAppFont(value: string | null): AppFont {
  // The former custom choice now resolves to its replacement; retain the storage key.
  if (value === 'manrope') return 'comfortaa';
  return appFonts.find((font) => font === value) ?? 'system';
}

const families: Record<Exclude<AppFont, 'system'>, Record<AppFontWeight, string>> = {
  inter: { '200': 'Inter_200ExtraLight', '300': 'Inter_300Light', '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'Inter_700Bold' },
  comfortaa: { '200': 'Comfortaa_300Light', '300': 'Comfortaa_300Light', '400': 'Comfortaa_400Regular', '500': 'Comfortaa_500Medium', '600': 'Comfortaa_600SemiBold', '700': 'Comfortaa_700Bold' },
};

export function resolveFontStyle(font: AppFont, weight: AppFontWeight, loaded: boolean): TextStyle {
  if (font === 'system' || !loaded) return { fontWeight: weight };
  return { fontFamily: families[font][weight], fontWeight: 'normal' };
}

/** Comfortaa has proportional digits and no tnum feature; numeric roles keep System. */
export function resolveFinancialFontStyle(font: AppFont, weight: AppFontWeight, loaded: boolean): TextStyle {
  return {
    ...resolveFontStyle(font === 'comfortaa' ? 'system' : font, weight, loaded),
    fontVariant: ['tabular-nums'],
  };
}
