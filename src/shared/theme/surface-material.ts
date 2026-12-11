import type { GlassEffect, SurfaceStyle } from './surface-style';

export type SurfaceVariant = 'bar' | 'card' | 'sheet' | 'toolbar' | 'popup' | 'sticky';

/** One semantic chrome policy for all material containers. */
export function resolveSurfaceChrome(style: SurfaceStyle) {
  const glass = style === 'glass';
  return {
    glass,
    borderRole: glass ? 'surfaceLiquidBorder' : 'surfaceBorder',
    backdropRole: glass ? 'sheetBackdropLiquid' : 'sheetBackdropSolid',
  } as const;
}

/** Popup geometry is independent, but its material is the approved sheet profile.
 * The docked summary also reuses this flat, non-recursive overlay material.
 * All three must resolve identically on the same platform, regardless of a
 * registered Android scene target. Keep native scene sampling for bars only.
 * Native Liquid must not be masked by the stronger translucent fallback tint.
 */
export function resolveSurfaceMaterial(variant: SurfaceVariant, style: SurfaceStyle, effect: GlassEffect, platform: string, hasContentTarget: boolean) {
  const profile = variant === 'popup' || variant === 'sticky' ? 'sheet' : variant;
  const chrome = resolveSurfaceChrome(effect === 'disabled' ? 'solid' : style);
  const nativeBlur = chrome.glass && profile !== 'toolbar' && effect === 'native'
    && (platform === 'ios' || (platform === 'android' && hasContentTarget && profile === 'bar'));
  // The approved Solid BottomSheet host uses canvas, not the ordinary card surface.
  const fillRole = !chrome.glass ? (profile === 'sheet' ? 'canvas' : 'surface')
    : profile === 'toolbar' || (nativeBlur && profile === 'card') ? 'surfaceGlassCard'
    : nativeBlur ? 'surfaceGlass'
    : profile === 'sheet' ? 'surfaceLiquidSheet'
    : 'surfaceGlassFallback';
  return { ...chrome, nativeBlur, fillRole } as const;
}
