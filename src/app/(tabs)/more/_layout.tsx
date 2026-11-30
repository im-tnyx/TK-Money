import { Stack } from 'expo-router';

import { useAppTheme } from '../../../shared/theme/theme-provider';
import { TopBar } from '../../../shared/ui/top-bar';

export const unstable_settings = { anchor: 'index' };

export default function MoreLayout() {
  const { colors } = useAppTheme();

  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.canvas },
        header: ({ back, navigation, options, route }) => (
          <TopBar title={options.title ?? route.name} onBack={back ? navigation.goBack : undefined} />
        ),
      }}
    >
      <Stack.Screen name="index" options={{ title: 'More' }} />
      <Stack.Screen name="appearance" options={{ title: 'Appearance' }} />
    </Stack>
  );
}
