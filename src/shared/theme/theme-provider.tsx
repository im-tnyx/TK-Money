import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { themePreference } from '../../data/preferences/theme-preference';
import { useSurfaceBlur } from '../../platform/use-surface-blur';
import { resolveSurfaceStyle, type SurfaceStyle } from './surface-style';
import { resolveThemeMode, type ThemeMode } from './theme-mode';
import { themeColors } from './tokens';

type ThemeContextValue = {
  mode: ThemeMode;
  surfaceStyle: SurfaceStyle;
  resolvedSurfaceStyle: SurfaceStyle;
  isDark: boolean;
  isReady: boolean;
  isSaving: boolean;
  colors: (typeof themeColors)[keyof typeof themeColors];
  setMode: (mode: ThemeMode) => Promise<void>;
  setSurfaceStyle: (style: SurfaceStyle) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const canUseGlass = useSurfaceBlur();
  const [mode, updateMode] = useState<ThemeMode>('system');
  const [surfaceStyle, updateSurfaceStyle] = useState<SurfaceStyle>('solid');
  const [isReady, setReady] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const writePending = useRef(false);

  useEffect(() => {
    let mounted = true;
    void Promise.allSettled([themePreference.read(), themePreference.readSurfaceStyle()])
      .then(([savedMode, savedSurfaceStyle]) => {
        if (!mounted) return;
        if (savedMode.status === 'fulfilled') updateMode(savedMode.value);
        if (savedSurfaceStyle.status === 'fulfilled') updateSurfaceStyle(savedSurfaceStyle.value);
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
      surfaceStyle,
      resolvedSurfaceStyle: resolveSurfaceStyle(surfaceStyle, canUseGlass),
      isDark: resolvedMode === 'dark',
      isReady,
      isSaving,
      colors: themeColors[resolvedMode],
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
    };
  }, [mode, surfaceStyle, systemScheme, canUseGlass, isReady, isSaving]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useAppTheme must be used inside ThemeProvider');
  return theme;
}
