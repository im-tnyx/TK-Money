import type { FontFamilyDefinition, FontSource } from 'expo-font';
import { fontFaceNames, nativeFontFamilies, type AppFont, type AppFontWeight } from './app-font';

/** The SDK 58 iOS loader commits one ordered family only after all six files
 * register. Never publish twelve unrelated aliases or request regular weight
 * for every static face on this path. Loading still is not a glyph-render test. */
export function fontRegistration(font: Exclude<AppFont, 'system'>,
    sources: Readonly<Record<string, FontSource>>, platform: string): Record<string, FontSource> | FontFamilyDefinition[] {
  if (platform !== 'ios') return { ...sources };
  const weights: AppFontWeight[] = ['200', '300', '400', '500', '600', '700'];
  const fontDefinitions = weights.map(weight => {
    const path = sources[fontFaceNames[font][weight]];
    if (path === undefined) throw Error('Incomplete bundled font family');
    return { path, weight: Number(weight), style: 'normal' as const };
  });
  return [{ fontFamily: nativeFontFamilies[font], fontDefinitions }];
}
