export const surfaceStyles = ['solid', 'glass'] as const;
export type SurfaceStyle = (typeof surfaceStyles)[number];

export function parseSurfaceStyle(value: string | null): SurfaceStyle {
  // Older installations may still have Tinted saved; map it to the nearest supported style.
  return value === 'glass' ? 'glass' : 'solid';
}

export function resolveSurfaceStyle(style: SurfaceStyle, canUseGlass: boolean): SurfaceStyle {
  return style === 'glass' && !canUseGlass ? 'solid' : style;
}
