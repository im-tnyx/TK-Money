import { StyleSheet, View } from 'react-native';

import { AppTitle } from '../shared/ui/app-title';
import { colors } from '../shared/theme/colors';

export default function HomeRoute() {
  return (
    <View style={styles.container}>
      <AppTitle>TK Money</AppTitle>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.canvas,
  },
});
