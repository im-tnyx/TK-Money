import type { TextStyle } from 'react-native';

export const appFonts = ['system', 'inter', 'manrope'] as const;
export type AppFont = (typeof appFonts)[number];
export type AppFontWeight = '200' | '300' | '400' | '500' | '600' | '700';

export function parseAppFont(value: string | null): AppFont {
  return appFonts.find((font) => font === value) ?? 'system';
}

const families: Record<Exclude<AppFont, 'system'>, Record<AppFontWeight, string>> = {
  inter: { '200': 'Inter_200ExtraLight', '300': 'Inter_300Light', '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'Inter_700Bold' },
  manrope: { '200': 'Manrope_200ExtraLight', '300': 'Manrope_300Light', '400': 'Manrope_400Regular', '500': 'Manrope_500Medium', '600': 'Manrope_600SemiBold', '700': 'Manrope_700Bold' },
};

export function resolveFontStyle(font: AppFont, weight: AppFontWeight, loaded: boolean): TextStyle {
  if (font === 'system' || !loaded) return { fontWeight: weight };
  return { fontFamily: families[font][weight], fontWeight: 'normal' };
}
