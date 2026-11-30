import { Tabs } from 'expo-router/js-tabs';

import { BottomNavigation } from '../../shared/ui/bottom-navigation';

export const unstable_settings = { anchor: 'transactions' };

export default function TabsLayout() {
  return (
    <BottomNavigation>
      <Tabs.Screen name="transactions" options={{ title: 'Transactions' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
      <Tabs.Screen name="account" options={{ title: 'Account' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </BottomNavigation>
  );
}
