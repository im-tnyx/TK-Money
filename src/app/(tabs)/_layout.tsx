import { useEffect, useRef } from 'react';
import { Tabs } from 'expo-router/js-tabs';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { BackdropTargetProvider } from '../../shared/ui/backdrop-target';
import { BottomNavigation } from '../../shared/ui/bottom-navigation';
import { TabToolbarProvider } from '../../shared/ui/tab-toolbar-provider';

export const unstable_settings = { anchor: 'transactions' };

export default function TabsLayout() {
  const { isReady, fontLoadStatus, preloadFonts } = useAppTheme();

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
      <TabToolbarProvider>
        <BottomNavigation
          screenOptions={{ headerShown: false }}
        >
          <Tabs.Screen name="transactions" options={{ title: 'Trans.', tabBarAccessibilityLabel: 'Transactions' }} />
          <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
          <Tabs.Screen name="account" options={{ title: 'Account' }} />
          <Tabs.Screen name="more" options={{ title: 'More' }} />
        </BottomNavigation>
      </TabToolbarProvider>
    </BackdropTargetProvider>
  );
}
