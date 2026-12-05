import { parseAppFont, type AppFont } from '../../shared/theme/app-font';

export const APP_FONT_KEY = 'app-font-v1';

type FontStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<unknown>;
};

export async function readFontPreference(storage: FontStorage): Promise<AppFont> {
  return parseAppFont(await storage.getItem(APP_FONT_KEY));
}

export async function writeFontPreference(storage: FontStorage, font: AppFont): Promise<void> {
  await storage.setItem(APP_FONT_KEY, font);
}
