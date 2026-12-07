import { useEffect, useState } from 'react';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { Platform } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import * as NativeSplashScreen from 'expo-splash-screen';

import { CurrencyProvider } from '../shared/currency/currency-provider';
import { AccountsProvider } from '../platform/accounts/accounts-provider';
import { HapticFeedbackProvider } from '../platform/haptic-feedback';
import { SystemStatusBar } from '../platform/system-status-bar';
import { useReduceMotion } from '../platform/use-reduce-motion';
import { ThemeProvider, useAppTheme } from '../shared/theme/theme-provider';
import { shouldDismissNativeSplash } from '../shared/theme/font-load-state';
import { SceneOpeningContext } from '../shared/ui/use-scene-presentation-ready';
import { accountEntryAnimation, recordSceneOpeningEnd } from '../shared/ui/scene-presentation-policy';

void NativeSplashScreen.preventAutoHideAsync();

function AppStack() {
  const { colors, isReady, isDark } = useAppTheme();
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
    if (shouldDismissNativeSplash(isReady)) void NativeSplashScreen.hideAsync();
  }, [isReady]);
  return (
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
  );
}

export default function RootLayout() {
  return <ThemeProvider><HapticFeedbackProvider><CurrencyProvider><AccountsProvider><AppStack /></AccountsProvider></CurrencyProvider></HapticFeedbackProvider></ThemeProvider>;
}
