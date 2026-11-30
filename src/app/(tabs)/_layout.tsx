import { Tabs } from 'expo-router/js-tabs';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { BottomNavigation } from '../../shared/ui/bottom-navigation';

export const unstable_settings = { anchor: 'transactions' };

export default function TabsLayout() {
  const { colors } = useAppTheme();

  return (
    <BottomNavigation
      screenOptions={{
        headerTitleAlign: 'center',
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen name="transactions" options={{ title: 'Trans.', tabBarAccessibilityLabel: 'Transactions' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
      <Tabs.Screen name="account" options={{ title: 'Account' }} />
      <Tabs.Screen name="more" options={{ title: 'More', headerShown: false }} />
    </BottomNavigation>
  );
}
