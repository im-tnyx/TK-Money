import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import * as Font from 'expo-font';
import { useColorScheme } from 'react-native';

import { themePreference } from '../../data/preferences/theme-preference';
import { useSurfaceBlur } from '../../platform/use-surface-blur';
import { defaultAccentColor, type AccentColor } from './accent-color';
import { resolveFinancialFontStyle, resolveFontStyle, type AppFont, type AppFontWeight } from './app-font';
import { createFontLoadManager, initialFontLoadState, withStartupTimeout, type FontLoadState } from './font-load-state';
import { fontFamilySources } from './font-sources';
import { fontLicenseNotices } from './font-license-notices';
import { resolveSurfaceStyle, type GlassEffect, type SurfaceStyle } from './surface-style';
import { resolveThemeMode, type ThemeMode } from './theme-mode';
import { resolveThemeColors } from './tokens';

type ThemeContextValue = {
  mode: ThemeMode;
  accentColor: AccentColor;
  font: AppFont;
  resolvedFont: AppFont;
  fontLoadStatus: FontLoadState['status'];
  fontStyle: (weight: AppFontWeight) => ReturnType<typeof resolveFontStyle>;
  financialFontStyle: (weight: AppFontWeight) => ReturnType<typeof resolveFinancialFontStyle>;
  fontStyleForOption: (font: AppFont, weight: AppFontWeight) => ReturnType<typeof resolveFontStyle>;
  retryFontLoad: () => void;
  fontLicenseNotice: (font: AppFont) => string | null;
  surfaceStyle: SurfaceStyle;
  resolvedSurfaceStyle: SurfaceStyle;
  glassEffect: GlassEffect;
  isDark: boolean;
  isReady: boolean;
  isSaving: boolean;
  colors: ReturnType<typeof resolveThemeColors>;
  setMode: (mode: ThemeMode) => Promise<void>;
  setSurfaceStyle: (style: SurfaceStyle) => Promise<void>;
  setAccentColor: (color: AccentColor) => Promise<void>;
  setFont: (font: AppFont) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const glassEffect = useSurfaceBlur();
  const [mode, updateMode] = useState<ThemeMode>('system');
  const [surfaceStyle, updateSurfaceStyle] = useState<SurfaceStyle>('solid');
  const [accentColor, updateAccentColor] = useState<AccentColor>(defaultAccentColor);
  const [font, updateFont] = useState<AppFont>('system');
  const [fontLoadState, setFontLoadState] = useState<FontLoadState>(initialFontLoadState);
  const fontLoader = useRef<ReturnType<typeof createFontLoadManager> | null>(null);
  if (!fontLoader.current) {
    fontLoader.current = createFontLoadManager(
      async (family) => { await Font.loadAsync(fontFamilySources[family]); },
      setFontLoadState,
    );
  }
  const [isReady, setReady] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const writePending = useRef(false);

  useEffect(() => {
    let mounted = true;
    void withStartupTimeout(Promise.allSettled([
      themePreference.read(),
      themePreference.readSurfaceStyle(),
      themePreference.readAccentColor(),
      themePreference.readFont(),
    ])).then((saved) => {
      if (!mounted) return;
      if (saved) {
        const [savedMode, savedSurfaceStyle, savedAccentColor, savedFont] = saved;
        if (savedMode.status === 'fulfilled') updateMode(savedMode.value);
        if (savedSurfaceStyle.status === 'fulfilled') updateSurfaceStyle(savedSurfaceStyle.value);
        if (savedAccentColor.status === 'fulfilled') updateAccentColor(savedAccentColor.value);
        if (savedFont.status === 'fulfilled') updateFont(savedFont.value);
      }
      setReady(true);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (isReady) fontLoader.current?.select(font);
  }, [font, isReady]);

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedMode = resolveThemeMode(mode, systemScheme);
    const fontSelectionPending = fontLoadState.requested !== font;
    const resolvedFont = fontSelectionPending ? 'system' : fontLoadState.resolved;
    const fontLoadStatus = fontSelectionPending ? 'loading' : fontLoadState.status;

    async function save(write: () => Promise<void>) {
      if (!isReady || writePending.current) return;

      writePending.current = true;
      setSaving(true);
      try {
        await write();
      } finally {
        writePending.current = false;
        setSaving(false);
      }
    }

    return {
      mode,
      accentColor,
      font,
      resolvedFont,
      fontLoadStatus,
      fontStyle: (weight) => resolveFontStyle(resolvedFont, weight, true),
      financialFontStyle: (weight) => resolveFinancialFontStyle(resolvedFont, weight, true),
      fontStyleForOption: (option, weight) => resolveFontStyle(option, weight, fontLoader.current?.isLoaded(option) ?? false),
      retryFontLoad: () => fontLoader.current?.retry(),
      fontLicenseNotice: (family) => family === 'system' ? null : fontLicenseNotices[family],
      surfaceStyle,
      glassEffect,
      resolvedSurfaceStyle: resolveSurfaceStyle(surfaceStyle, glassEffect),
      isDark: resolvedMode === 'dark',
      isReady,
      isSaving,
      colors: resolveThemeColors(resolvedMode, accentColor),
      setMode: async (nextMode) => {
        if (nextMode === mode) return;
        await save(async () => {
          await themePreference.write(nextMode);
          updateMode(nextMode);
        });
      },
      setSurfaceStyle: async (nextStyle) => {
        if (nextStyle === surfaceStyle) return;
        await save(async () => {
          await themePreference.writeSurfaceStyle(nextStyle);
          updateSurfaceStyle(nextStyle);
        });
      },
      setAccentColor: async (nextColor) => {
        if (nextColor === accentColor) return;
        await save(async () => {
          await themePreference.writeAccentColor(nextColor);
          updateAccentColor(nextColor);
        });
      },
      setFont: async (nextFont) => {
        if (nextFont === font) return;
        await save(async () => {
          await themePreference.writeFont(nextFont);
          updateFont(nextFont);
        });
      },
    };
  }, [mode, surfaceStyle, accentColor, font, fontLoadState, systemScheme, glassEffect, isReady, isSaving]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useAppTheme must be used inside ThemeProvider');
  return theme;
}
