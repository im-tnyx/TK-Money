import { Stack } from 'expo-router';
import { useState } from 'react';
import { BackupNavigationContext } from '../../../features/settings/backup-navigation-context';

import { useReduceMotion } from '../../../platform/use-reduce-motion';
import { settingsStackAnimation } from '../../../features/settings/settings-navigation';
import { useAppTheme } from '../../../shared/theme/theme-provider';

export const unstable_settings = { anchor: 'index' };

export default function MoreLayout() {
  const { colors } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const [completedKeys, setCompletedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const completeOpening = (key: string, closing: boolean) => {
    if (!closing) setCompletedKeys(previous => previous.has(key) ? previous : new Set([...previous, key]));
  };
  const removeOpening = (key: string) => setCompletedKeys(previous => {
    if (!previous.has(key)) return previous;
    const next = new Set(previous); next.delete(key); return next;
  });

  return (
    <BackupNavigationContext.Provider value={{ reduceMotion, completedKeys }}>
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'More' }} />
      <Stack.Screen name="account-groups" options={{ title: 'Account Groups', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="manage-accounts" options={{ title: 'Manage Accounts', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="automatic-backup" options={{ title: "Backup", gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }}
        listeners={({ route }) => ({
          transitionEnd: ({ data }) => completeOpening(route.key, data.closing),
          removed: () => removeOpening(route.key),
        })} />
      <Stack.Screen name="storage-information" options={{ title: "Storage information", gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="data-backup" options={{ title: 'Data & Backup', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }}
        listeners={({ route }) => ({
          transitionEnd: ({ data }) => completeOpening(route.key, data.closing),
          removed: () => removeOpening(route.key),
        })} />
      <Stack.Screen name="settings" options={{ title: 'App settings', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="currency-main" options={{ title: 'Main Currency', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="currency-sub" options={{ title: 'Sub Currency', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="currency-detail" options={{ title: 'Sub Currency Details', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
    </Stack>
    </BackupNavigationContext.Provider>
  );
}
