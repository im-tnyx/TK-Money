import { View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';

export function HomeScreen() {
  const { colors } = useAppTheme();
  return <View style={{ flex: 1, backgroundColor: colors.canvas }} />;
}
