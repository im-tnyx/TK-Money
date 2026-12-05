import type { AccentColor } from '../../shared/theme/accent-color';
import type { AppFont } from '../../shared/theme/app-font';
import type { SurfaceStyle } from '../../shared/theme/surface-style';
import type { ThemeMode } from '../../shared/theme/theme-mode';

export const themeModeLabels: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export const surfaceStyleLabels: Record<SurfaceStyle, string> = {
  solid: 'Solid',
  glass: 'Liquid',
};
export const accentColorLabels: Record<AccentColor, string> = {
  green: 'Green',
  blue: 'Blue',
  violet: 'Violet',
  teal: 'Teal',
  red: 'Red',
};
export const appFontLabels: Record<AppFont, string> = {
  system: 'System',
  inter: 'Inter',
  comfortaa: 'Comfortaa',
};
