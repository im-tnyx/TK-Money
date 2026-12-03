import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { themePreference } from '../../data/preferences/theme-preference';
import { useSurfaceBlur } from '../../platform/use-surface-blur';
import { defaultAccentColor, type AccentColor } from './accent-color';
import { resolveSurfaceStyle, type GlassEffect, type SurfaceStyle } from './surface-style';
import { resolveThemeMode, type ThemeMode } from './theme-mode';
import { resolveThemeColors } from './tokens';

type ThemeContextValue = {
  mode: ThemeMode;
  accentColor: AccentColor;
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
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const glassEffect = useSurfaceBlur();
  const [mode, updateMode] = useState<ThemeMode>('system');
  const [surfaceStyle, updateSurfaceStyle] = useState<SurfaceStyle>('solid');
  const [accentColor, updateAccentColor] = useState<AccentColor>(defaultAccentColor);
  const [isReady, setReady] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const writePending = useRef(false);

  useEffect(() => {
    let mounted = true;
    void Promise.allSettled([
      themePreference.read(),
      themePreference.readSurfaceStyle(),
      themePreference.readAccentColor(),
    ])
      .then(([savedMode, savedSurfaceStyle, savedAccentColor]) => {
        if (!mounted) return;
        if (savedMode.status === 'fulfilled') updateMode(savedMode.value);
        if (savedSurfaceStyle.status === 'fulfilled') updateSurfaceStyle(savedSurfaceStyle.value);
        if (savedAccentColor.status === 'fulfilled') updateAccentColor(savedAccentColor.value);
        setReady(true);
      });
    return () => { mounted = false; };
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedMode = resolveThemeMode(mode, systemScheme);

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
    };
  }, [mode, surfaceStyle, accentColor, systemScheme, glassEffect, isReady, isSaving]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useAppTheme must be used inside ThemeProvider');
  return theme;
}
