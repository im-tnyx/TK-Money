import { useEffect, useRef } from 'react';
import { Tabs } from 'expo-router/js-tabs';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { BackdropTargetProvider } from '../../shared/ui/backdrop-target';
import { BottomNavigation } from '../../shared/ui/bottom-navigation';
import { TopBar } from '../../shared/ui/top-bar';

export const unstable_settings = { anchor: 'transactions' };

export default function TabsLayout() {
  const { resolvedSurfaceStyle, isReady, fontLoadStatus, preloadFonts } = useAppTheme();

  // Tabs mount after launch; schedule one idle preload, not one per font selection.
  const idlePreloadStarted = useRef(false);
  useEffect(() => {
    if (!isReady || fontLoadStatus === 'loading' || idlePreloadStarted.current) return;
    const start = () => {
      idlePreloadStarted.current = true;
      preloadFonts();
    };
    if (typeof requestIdleCallback === 'function' && typeof cancelIdleCallback === 'function') {
      const idle = requestIdleCallback(start, { timeout: 1000 });
      return () => cancelIdleCallback(idle);
    }
    const timer = setTimeout(start, 250);
    return () => clearTimeout(timer);
  }, [isReady, fontLoadStatus, preloadFonts]);

  return (
    <BackdropTargetProvider>
      <BottomNavigation
        screenOptions={{
          headerTransparent: resolvedSurfaceStyle === 'glass',
          header: ({ options, route }) => <TopBar title={options.title ?? route.name} />,
        }}
      >
        <Tabs.Screen name="transactions" options={{ title: 'Trans.', tabBarAccessibilityLabel: 'Transactions' }} />
        <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
        <Tabs.Screen name="account" options={{ title: 'Account', headerShown: false }} />
        <Tabs.Screen name="more" options={{ title: 'More', headerShown: false }} />
      </BottomNavigation>
    </BackdropTargetProvider>
  );
}
