import type { GlassEffect, SurfaceStyle } from './surface-style';

export type SurfaceVariant = 'bar' | 'card' | 'sheet' | 'toolbar' | 'popup';

/** One semantic chrome policy for all material containers. */
export function resolveSurfaceChrome(style: SurfaceStyle) {
  const glass = style === 'glass';
  return {
    glass,
    borderRole: glass ? 'surfaceLiquidBorder' : 'surfaceBorder',
    backdropRole: glass ? 'sheetBackdropLiquid' : 'sheetBackdropSolid',
  } as const;
}

/** Native Liquid must not be masked by the stronger translucent fallback tint.
 * Sheet and popup share exactly the same material branch at equal capabilities.
 */
export function resolveSurfaceMaterial(variant: SurfaceVariant, style: SurfaceStyle, effect: GlassEffect, platform: string, hasContentTarget: boolean) {
  const chrome = resolveSurfaceChrome(effect === 'disabled' ? 'solid' : style);
  const nativeBlur = chrome.glass && variant !== 'toolbar' && effect === 'native'
    && (platform === 'ios' || (platform === 'android' && hasContentTarget && (variant === 'bar' || variant === 'popup')));
  const fillRole = !chrome.glass ? 'surface'
    : variant === 'toolbar' || (nativeBlur && variant === 'card') ? 'surfaceGlassCard'
    : nativeBlur ? 'surfaceGlass'
    : variant === 'sheet' || variant === 'popup' ? 'surfaceLiquidSheet'
    : 'surfaceGlassFallback';
  return { ...chrome, nativeBlur, fillRole } as const;
}
