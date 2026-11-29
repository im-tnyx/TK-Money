import { View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { AppTitle } from '../../shared/ui/app-title';

export function HomeScreen() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas }}>
      <AppTitle>Tanik</AppTitle>
    </View>
  );
}
