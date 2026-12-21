import { useEffect, useState, type ComponentType } from 'react';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { Platform } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import * as NativeSplashScreen from 'expo-splash-screen';

import { CurrencyProvider, useCurrencyPreferences } from '../shared/currency/currency-provider';
import { AccountsProvider, useAccountStorageStartupReady } from '../platform/accounts/accounts-provider';
import { HapticFeedbackProvider } from '../platform/haptic-feedback';
import { SystemStatusBar } from '../platform/system-status-bar';
import { useReduceMotion } from '../platform/use-reduce-motion';
import { ThemeProvider, useAppTheme } from '../shared/theme/theme-provider';
import { shouldDismissNativeSplash } from '../shared/theme/font-load-state';
import { AppStartupReadyContext, appStartupReady } from '../platform/startup/app-startup-readiness';
import { SceneOpeningContext } from '../shared/ui/use-scene-presentation-ready';
import { accountEntryAnimation, recordSceneOpeningEnd } from '../shared/ui/scene-presentation-policy';

void NativeSplashScreen.preventAutoHideAsync();

// Only the private entry supplies this development host before Expo Router loads the layout.
const PrivateCredentialHost: ComponentType | null = __DEV__ && Platform.OS === 'android' &&
  process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE === '1' &&
  typeof (globalThis as typeof globalThis & { __TK_DBR07C_PRIVATE_HOST__?: unknown }).__TK_DBR07C_PRIVATE_HOST__ === 'function'
  ? (globalThis as typeof globalThis & { __TK_DBR07C_PRIVATE_HOST__?: ComponentType }).__TK_DBR07C_PRIVATE_HOST__! : null;

function AppStack() {
  const { colors, isReady, isDark, fontLoadStatus } = useAppTheme();
  const currency = useCurrencyPreferences();
  const accountsReady = useAccountStorageStartupReady();
  const [startupElapsed, setStartupElapsed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setStartupElapsed(true), 12000);
    return () => clearTimeout(timer);
  }, []);
  const startupReady = appStartupReady(isReady, fontLoadStatus !== 'loading',
    currency.isReady || currency.hasReadError, accountsReady, startupElapsed);
  const reduceMotion = useReduceMotion();
  const addAccountAnimation = accountEntryAnimation(Platform.OS, reduceMotion);
  const [completedKey, setCompletedKey] = useState<string | null>(null);
  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: colors.canvas,
      card: colors.surface,
      text: colors.textPrimary,
      border: colors.surfaceBorder,
      primary: colors.accent,
    },
  };

  useEffect(() => {
    if (Platform.OS === 'android') {
      void SystemUI.setBackgroundColorAsync(colors.canvas).catch(() => {});
    }
  }, [colors.canvas]);

  useEffect(() => {
    if (shouldDismissNativeSplash(startupReady)) void NativeSplashScreen.hideAsync().catch(() => {});
  }, [startupReady]);
  return (
    <AppStartupReadyContext.Provider value={startupReady}>
    <NavigationThemeProvider value={navigationTheme}>
      <SystemStatusBar />
      <SceneOpeningContext.Provider value={{ animation: addAccountAnimation, completedKey }}>
      <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen
          name="(tabs)"
          options={{ animation: reduceMotion ? 'none' : 'fade', animationTypeForReplace: 'push' }}
        />
        <Stack.Screen name="account-detail" options={{ animation: reduceMotion ? 'none' : 'default' }} />
        <Stack.Screen name="add-account" options={{ animation: addAccountAnimation }}
          listeners={({ route }) => ({
            transitionEnd: ({ data }) => {
              setCompletedKey(previous => recordSceneOpeningEnd(previous, route.key, data.closing));
            },
            removed: () => setCompletedKey(previous => previous === route.key ? null : previous),
          })} />
      </Stack>
      </SceneOpeningContext.Provider>
    </NavigationThemeProvider>
    </AppStartupReadyContext.Provider>
  );
}

export default function RootLayout() {
  return <ThemeProvider><HapticFeedbackProvider><CurrencyProvider><AccountsProvider><AppStack /></AccountsProvider></CurrencyProvider></HapticFeedbackProvider>
    {PrivateCredentialHost ? <PrivateCredentialHost /> : null}</ThemeProvider>;
}
