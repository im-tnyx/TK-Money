import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as NativeSplashScreen from 'expo-splash-screen';

import { HapticFeedbackProvider } from '../platform/haptic-feedback';
import { SystemStatusBar } from '../platform/system-status-bar';
import { useReduceMotion } from '../platform/use-reduce-motion';
import { ThemeProvider, useAppTheme } from '../shared/theme/theme-provider';

void NativeSplashScreen.preventAutoHideAsync();

function AppStack() {
  const { colors, isReady } = useAppTheme();
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (isReady) void NativeSplashScreen.hideAsync();
  }, [isReady]);
  return (
    <>
      <SystemStatusBar />
      <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen
          name="(tabs)"
          options={{ animation: reduceMotion ? 'none' : 'fade', animationTypeForReplace: 'push' }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return <ThemeProvider><HapticFeedbackProvider><AppStack /></HapticFeedbackProvider></ThemeProvider>;
}
