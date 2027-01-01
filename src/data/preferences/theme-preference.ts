import { preferenceAdmission } from './preference-admission';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseAccentColor, type AccentColor } from '../../shared/theme/accent-color';
import type { AppFont } from '../../shared/theme/app-font';
import { readFontPreference, writeFontPreference } from './font-preference';
import { parseSurfaceStyle, type SurfaceStyle } from '../../shared/theme/surface-style';
import { parseThemeMode, type ThemeMode } from '../../shared/theme/theme-mode';

const THEME_MODE_KEY = 'theme-mode-v1';
const SURFACE_STYLE_KEY = 'surface-style-v1';
const ACCENT_COLOR_KEY = 'accent-color-v1';

export const themePreference = {
  async read(): Promise<ThemeMode> {
    return parseThemeMode(await AsyncStorage.getItem(THEME_MODE_KEY));
  },
  async write(mode: ThemeMode): Promise<void> {
    await preferenceAdmission.write(() => AsyncStorage.setItem(THEME_MODE_KEY, mode));
  },
  async readSurfaceStyle(): Promise<SurfaceStyle> {
    return parseSurfaceStyle(await AsyncStorage.getItem(SURFACE_STYLE_KEY));
  },
  async writeSurfaceStyle(style: SurfaceStyle): Promise<void> {
    await preferenceAdmission.write(() => AsyncStorage.setItem(SURFACE_STYLE_KEY, style));
  },
  async readAccentColor(): Promise<AccentColor> {
    return parseAccentColor(await AsyncStorage.getItem(ACCENT_COLOR_KEY));
  },
  async writeAccentColor(color: AccentColor): Promise<void> {
    await preferenceAdmission.write(() => AsyncStorage.setItem(ACCENT_COLOR_KEY, color));
  },
  async readFont(): Promise<AppFont> {
    return readFontPreference(AsyncStorage);
  },
  async writeFont(font: AppFont): Promise<void> {
    await preferenceAdmission.write(() => writeFontPreference(AsyncStorage, font));
  },
};
