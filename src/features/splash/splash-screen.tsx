import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { AppTitle } from '../../shared/ui/app-title';

export function SplashScreen() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <AppTitle>Tanik</AppTitle>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
