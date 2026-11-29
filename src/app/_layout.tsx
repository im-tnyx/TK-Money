import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as NativeSplashScreen from 'expo-splash-screen';

import { SystemStatusBar } from '../platform/system-status-bar';
import { ThemeProvider, useAppTheme } from '../shared/theme/theme-provider';

void NativeSplashScreen.preventAutoHideAsync();

function AppStack() {
  const { colors, isReady } = useAppTheme();

  useEffect(() => {
    if (isReady) void NativeSplashScreen.hideAsync();
  }, [isReady]);
  return (
    <>
      <SystemStatusBar />
      <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: colors.canvas } }} />
    </>
  );
}

export default function RootLayout() {
  return <ThemeProvider><AppStack /></ThemeProvider>;
}
