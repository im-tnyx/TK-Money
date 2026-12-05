import type { TextStyle } from 'react-native';

export const appFonts = ['system', 'inter', 'nunito'] as const;
export type AppFont = (typeof appFonts)[number];
export type AppFontWeight = '200' | '300' | '400' | '500' | '600' | '700';

export function parseAppFont(value: string | null): AppFont {
  // Both previous rounded-font choices resolve to their replacement without rewriting storage.
  if (value === 'manrope' || value === 'comfortaa') return 'nunito';
  return appFonts.find((font) => font === value) ?? 'system';
}

const families: Record<Exclude<AppFont, 'system'>, Record<AppFontWeight, string>> = {
  inter: { '200': 'Inter_200ExtraLight', '300': 'Inter_300Light', '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold', '700': 'Inter_700Bold' },
  nunito: { '200': 'Nunito_200ExtraLight', '300': 'Nunito_300Light', '400': 'Nunito_400Regular', '500': 'Nunito_500Medium', '600': 'Nunito_600SemiBold', '700': 'Nunito_700Bold' },
};

export function resolveFontStyle(font: AppFont, weight: AppFontWeight, loaded: boolean): TextStyle {
  if (font === 'system' || !loaded) return { fontWeight: weight };
  return { fontFamily: families[font][weight], fontWeight: 'normal' };
}

/** Nunito has equal default digit advances; keep tabular intent for all financial roles. */
export function resolveFinancialFontStyle(font: AppFont, weight: AppFontWeight, loaded: boolean): TextStyle {
  return {
    ...resolveFontStyle(font, weight, loaded),
    fontVariant: ['tabular-nums'],
  };
}
