import type { SurfaceStyle } from '../../shared/theme/surface-style';
import type { ThemeMode } from '../../shared/theme/theme-mode';

export const themeModeLabels: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export const surfaceStyleLabels: Record<SurfaceStyle, string> = {
  solid: 'Solid',
  tinted: 'Tinted',
  glass: 'Glass',
};
