import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';

import { themePreference } from '../../data/preferences/theme-preference';
import { resolveThemeMode, type ThemeMode } from './theme-mode';
import { themeColors } from './tokens';

type ThemeContextValue = {
  mode: ThemeMode;
  isDark: boolean;
  isReady: boolean;
  isSavingMode: boolean;
  colors: (typeof themeColors)[keyof typeof themeColors];
  setMode: (mode: ThemeMode) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useColorScheme();
  const [mode, updateMode] = useState<ThemeMode>('system');
  const [isReady, setReady] = useState(false);
  const [isSavingMode, setSavingMode] = useState(false);
  const modeWritePending = useRef(false);

  useEffect(() => {
    let mounted = true;
    themePreference.read()
      .then((savedMode) => {
        if (mounted) updateMode(savedMode);
      })
      .catch(() => {
        // The default follows the system when the preference is unavailable.
      })
      .finally(() => {
        if (mounted) setReady(true);
      });
    return () => { mounted = false; };
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedMode = resolveThemeMode(mode, systemScheme);
    return {
      mode,
      isDark: resolvedMode === 'dark',
      isReady,
      isSavingMode,
      colors: themeColors[resolvedMode],
      setMode: async (nextMode) => {
        if (!isReady || modeWritePending.current || nextMode === mode) return;

        modeWritePending.current = true;
        setSavingMode(true);
        try {
          await themePreference.write(nextMode);
          updateMode(nextMode);
        } finally {
          modeWritePending.current = false;
          setSavingMode(false);
        }
      },
    };
  }, [mode, systemScheme, isReady, isSavingMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useAppTheme must be used inside ThemeProvider');
  return theme;
}
