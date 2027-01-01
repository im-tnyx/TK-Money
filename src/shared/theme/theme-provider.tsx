import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import * as Font from 'expo-font';
import { Platform, useColorScheme } from 'react-native';

import { themePreference } from '../../data/preferences/theme-preference';
import { useSurfaceBlur } from '../../platform/use-surface-blur';
import { defaultAccentColor, type AccentColor } from './accent-color';
import { resolveFinancialFontStyle, resolveFontStyle, type AppFont, type AppFontWeight } from './app-font';
import { createFontLoadManager, initialFontLoadState, withStartupTimeout, type FontLoadState } from './font-load-state';
import { fontFamilySources } from './font-sources';
import { fontRegistration } from './native-font-registration';
import { fontLicenseNotices } from './font-license-notices';
import { resolveSurfaceStyle, type GlassEffect, type SurfaceStyle } from './surface-style';
import { resolveThemeMode, type ThemeMode } from './theme-mode';
import { resolveThemeColors } from './tokens';

type ThemeContextValue = {
  mode: ThemeMode;
  accentColor: AccentColor;
  requestedFont: AppFont;
  persistedFont: AppFont;
  resolvedFont: AppFont;
  fontLoadStatus: FontLoadState['fontLoadStatus'];
  loadedFonts: FontLoadState['loadedFonts'];
  fontLoadFailure: FontLoadState['failure'];
  preloadFonts: () => void;
  fontStyle: (weight: AppFontWeight) => ReturnType<typeof resolveFontStyle>;
  financialFontStyle: (weight: AppFontWeight) => ReturnType<typeof resolveFinancialFontStyle>;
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
  reloadAfterMaintenance: () => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const FontPurposeContext = createContext<'app' | 'recovery'>('app');

/** Font selection and retry must remain readable even if native rendering
 * fails after a successful load. This scope changes no preference or tokens. */
export function FontRecoveryTypography({ children, active = true }: PropsWithChildren<{ active?: boolean }>) {
  return <FontPurposeContext.Provider value={active ? 'recovery' : 'app'}>{children}</FontPurposeContext.Provider>;
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const glassEffect = useSurfaceBlur();
  const [mode, updateMode] = useState<ThemeMode>('system');
  const [surfaceStyle, updateSurfaceStyle] = useState<SurfaceStyle>('solid');
  const [accentColor, updateAccentColor] = useState<AccentColor>(defaultAccentColor);
  const [isReady, setReady] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const writePending = useRef(false);
  const writeEpoch = useRef(0);
  const hydrationEpoch = useRef(0);
  const persistPreference = useCallback(async (write: () => Promise<void>) => {
    if (writePending.current) return false;
    writePending.current = true;
    writeEpoch.current++;
    setSaving(true);
    try {
      await write();
      return true;
    } finally {
      writePending.current = false;
      setSaving(false);
    }
  }, []);

  const [fontLoadState, setFontLoadState] = useState<FontLoadState>(initialFontLoadState);
  const fontLoader = useRef<ReturnType<typeof createFontLoadManager> | null>(null);
  if (!fontLoader.current) {
    fontLoader.current = createFontLoadManager(
      async (family) => { await Font.loadAsync(fontRegistration(family, fontFamilySources[family], Platform.OS)); },
      async (font) => {
        const saved = await persistPreference(() => themePreference.writeFont(font));
        if (!saved) throw Error('Another preference write is pending');
      },
      setFontLoadState,
    );
  }
  const preloadFonts = useCallback(() => { fontLoader.current?.preload(); }, []);

  useEffect(() => {
    let mounted = true;
    const stamp = hydrationEpoch.current;
    void withStartupTimeout(Promise.allSettled([
      themePreference.read(),
      themePreference.readSurfaceStyle(),
      themePreference.readAccentColor(),
      themePreference.readFont(),
    ])).then((saved) => {
      if (!mounted || stamp !== hydrationEpoch.current) return;
      let savedFontChoice: AppFont = 'system';
      if (saved) {
        const [savedMode, savedSurfaceStyle, savedAccentColor, savedFont] = saved;
        if (savedMode.status === 'fulfilled') updateMode(savedMode.value);
        if (savedSurfaceStyle.status === 'fulfilled') updateSurfaceStyle(savedSurfaceStyle.value);
        if (savedAccentColor.status === 'fulfilled') updateAccentColor(savedAccentColor.value);
        if (savedFont.status === 'fulfilled') savedFontChoice = savedFont.value;
      }
      void fontLoader.current?.hydrate(savedFontChoice);
      setReady(true);
    });
    return () => { mounted = false; };
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedMode = resolveThemeMode(mode, systemScheme);
    const { requestedFont, persistedFont, resolvedFont, fontLoadStatus, loadedFonts, failure } = fontLoadState;

    async function save(write: () => Promise<void>) {
      if (!isReady) return;
      await persistPreference(write);
    }

    return {
      reloadAfterMaintenance: async () => {
        if (writePending.current) throw new Error('Theme write still pending');
        const stamp = writeEpoch.current;
        const [savedMode, savedSurface, savedAccent, savedFont] = await Promise.all([
          themePreference.read(), themePreference.readSurfaceStyle(), themePreference.readAccentColor(), themePreference.readFont()]);
        if (writePending.current) throw new Error('Theme write still pending');
        if (stamp !== writeEpoch.current) throw new Error('Theme write superseded reload');
        hydrationEpoch.current++;
        updateMode(savedMode); updateSurfaceStyle(savedSurface); updateAccentColor(savedAccent);
        await fontLoader.current?.reloadAfterMaintenance(savedFont);
        setReady(true);
      },
      mode,
      accentColor,
      requestedFont,
      persistedFont,
      resolvedFont,
      fontLoadStatus,
      loadedFonts,
      fontLoadFailure: failure,
      preloadFonts,
      fontStyle: (weight) => resolveFontStyle(resolvedFont, weight, true, Platform.OS),
      financialFontStyle: (weight) => resolveFinancialFontStyle(resolvedFont, weight, true, Platform.OS),
      retryFontLoad: () => {
        if (isReady && !writePending.current) void fontLoader.current?.retry();
      },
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
        if (!isReady || writePending.current) return;
        await fontLoader.current?.select(nextFont);
      },
    };
  }, [mode, surfaceStyle, accentColor, fontLoadState, systemScheme, glassEffect, isReady, isSaving, persistPreference, preloadFonts]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  const fontPurpose = useContext(FontPurposeContext);
  const value = useMemo(() => theme && fontPurpose === 'recovery' ? {
    ...theme,
    fontStyle: (weight: AppFontWeight) => resolveFontStyle('system', weight, true),
    financialFontStyle: (weight: AppFontWeight) => resolveFinancialFontStyle('system', weight, true),
  } : theme, [theme, fontPurpose]);
  if (!theme) throw new Error('useAppTheme must be used inside ThemeProvider');
  return value!;
}
