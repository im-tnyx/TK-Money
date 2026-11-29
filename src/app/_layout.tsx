import { Stack } from 'expo-router';

import { SystemStatusBar } from '../platform/system-status-bar';
import { colors } from '../shared/theme/colors';

export default function RootLayout() {
  return (
    <>
      <SystemStatusBar />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
    </>
  );
}
