import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseThemeMode, type ThemeMode } from '../../shared/theme/theme-mode';

const THEME_MODE_KEY = 'theme-mode-v1';

export const themePreference = {
  async read(): Promise<ThemeMode> {
    return parseThemeMode(await AsyncStorage.getItem(THEME_MODE_KEY));
  },
  async write(mode: ThemeMode): Promise<void> {
    await AsyncStorage.setItem(THEME_MODE_KEY, mode);
  },
};
