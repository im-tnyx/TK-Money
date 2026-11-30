import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseSurfaceStyle, type SurfaceStyle } from '../../shared/theme/surface-style';
import { parseThemeMode, type ThemeMode } from '../../shared/theme/theme-mode';

const THEME_MODE_KEY = 'theme-mode-v1';
const SURFACE_STYLE_KEY = 'surface-style-v1';

export const themePreference = {
  async read(): Promise<ThemeMode> {
    return parseThemeMode(await AsyncStorage.getItem(THEME_MODE_KEY));
  },
  async write(mode: ThemeMode): Promise<void> {
    await AsyncStorage.setItem(THEME_MODE_KEY, mode);
  },
  async readSurfaceStyle(): Promise<SurfaceStyle> {
    return parseSurfaceStyle(await AsyncStorage.getItem(SURFACE_STYLE_KEY));
  },
  async writeSurfaceStyle(style: SurfaceStyle): Promise<void> {
    await AsyncStorage.setItem(SURFACE_STYLE_KEY, style);
  },
};
