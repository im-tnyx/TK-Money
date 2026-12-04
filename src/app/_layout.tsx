import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationThemeProvider } from 'expo-router';
import { Platform } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import * as NativeSplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';

import { HapticFeedbackProvider } from '../platform/haptic-feedback';
import { SystemStatusBar } from '../platform/system-status-bar';
import { useReduceMotion } from '../platform/use-reduce-motion';
import { ThemeProvider, useAppTheme } from '../shared/theme/theme-provider';
import { fontSources } from '../shared/theme/font-sources';

void NativeSplashScreen.preventAutoHideAsync();

function AppStack({ fontsReady }: { fontsReady: boolean }) {
  const { colors, isReady, isDark } = useAppTheme();
  const reduceMotion = useReduceMotion();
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
    if (isReady && fontsReady) void NativeSplashScreen.hideAsync();
  }, [isReady, fontsReady]);
  return (
    <NavigationThemeProvider value={navigationTheme}>
      <SystemStatusBar />
      <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen
          name="(tabs)"
          options={{ animation: reduceMotion ? 'none' : 'fade', animationTypeForReplace: 'push' }}
        />
      </Stack>
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontSources);
  return <ThemeProvider fontsLoaded={fontsLoaded}><HapticFeedbackProvider><AppStack fontsReady={fontsLoaded || !!fontError} /></HapticFeedbackProvider></ThemeProvider>;
}
