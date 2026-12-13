import { Stack } from 'expo-router';

import { useReduceMotion } from '../../../platform/use-reduce-motion';
import { settingsStackAnimation } from '../../../features/settings/settings-navigation';
import { useAppTheme } from '../../../shared/theme/theme-provider';

export const unstable_settings = { anchor: 'index' };

export default function MoreLayout() {
  const { colors } = useAppTheme();
  const reduceMotion = useReduceMotion();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'More' }} />
      <Stack.Screen name="account-groups" options={{ title: 'Account Groups', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="manage-accounts" options={{ title: 'Manage Accounts', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="backup-history" options={{ title: "Backup history", gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="automatic-backup" options={{ title: "Automatic backup", gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="storage-information" options={{ title: "Storage information", gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="data-backup" options={{ title: 'Data & Backup', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="settings" options={{ title: 'App settings', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="currency-main" options={{ title: 'Main Currency', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="currency-sub" options={{ title: 'Sub Currency', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
      <Stack.Screen name="currency-detail" options={{ title: 'Sub Currency Details', gestureEnabled: true, animation: settingsStackAnimation(reduceMotion) }} />
    </Stack>
  );
}
