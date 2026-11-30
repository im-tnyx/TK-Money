import { Stack } from 'expo-router';

import { useAppTheme } from '../../../shared/theme/theme-provider';

export const unstable_settings = { anchor: 'index' };

export default function MoreLayout() {
  const { colors } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        headerTitleAlign: 'center',
        headerStyle: { backgroundColor: colors.canvas },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="index" options={{ title: 'More' }} />
      <Stack.Screen name="appearance" options={{ title: 'Appearance', headerBackButtonDisplayMode: 'minimal' }} />
    </Stack>
  );
}
