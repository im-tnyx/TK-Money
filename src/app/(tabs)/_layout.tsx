import { Tabs } from 'expo-router/js-tabs';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { BackdropTargetProvider } from '../../shared/ui/backdrop-target';
import { BottomNavigation } from '../../shared/ui/bottom-navigation';
import { TopBar } from '../../shared/ui/top-bar';

export const unstable_settings = { anchor: 'transactions' };

export default function TabsLayout() {
  const { resolvedSurfaceStyle } = useAppTheme();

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
        <Tabs.Screen name="account" options={{ title: 'Account' }} />
        <Tabs.Screen name="more" options={{ title: 'More', headerShown: false }} />
      </BottomNavigation>
    </BackdropTargetProvider>
  );
}
