import { Stack } from 'expo-router';

import { useAppTheme } from '../../../shared/theme/theme-provider';

export const unstable_settings = { anchor: 'index' };

export default function MoreLayout() {
  const { colors } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        headerShown: false,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'More' }} />
      <Stack.Screen name="settings" options={{ title: 'App settings', gestureEnabled: true }} />
    </Stack>
  );
}
