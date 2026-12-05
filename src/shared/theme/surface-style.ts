export const surfaceStyles = ['solid', 'glass'] as const;
export type SurfaceStyle = (typeof surfaceStyles)[number];

export function parseSurfaceStyle(value: string | null): SurfaceStyle {
  // Older installations may still have Tinted saved; map it to the nearest supported style.
  return value === 'glass' ? 'glass' : 'solid';
}

export type GlassEffect = 'native' | 'translucent' | 'disabled';

export function resolveGlassEffect(platform: string, version: string | number, iosAllowsBlur: boolean): GlassEffect {
  if (platform === 'android') return Number(version) >= 31 ? 'native' : 'translucent';
  if (platform === 'ios' && iosAllowsBlur) return 'native';
  return 'disabled';
}

export function resolveSurfaceStyle(style: SurfaceStyle, effect: GlassEffect): SurfaceStyle {
  return effect === 'disabled' ? 'solid' : style;
}
