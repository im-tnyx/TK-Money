import { StatusBar } from 'expo-status-bar';

import { useAppTheme } from '../shared/theme/theme-provider';

export function SystemStatusBar() {
  const { isDark } = useAppTheme();
  return <StatusBar style={isDark ? 'light' : 'dark'} />;
}
