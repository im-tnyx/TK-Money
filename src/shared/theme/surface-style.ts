export const surfaceStyles = ['solid', 'tinted', 'glass'] as const;
export type SurfaceStyle = (typeof surfaceStyles)[number];

export function parseSurfaceStyle(value: string | null): SurfaceStyle {
  return value === 'tinted' || value === 'glass' ? value : 'solid';
}

export function resolveSurfaceStyle(style: SurfaceStyle, canUseGlass: boolean): SurfaceStyle {
  return style === 'glass' && !canUseGlass ? 'solid' : style;
}
