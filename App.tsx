import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Text accessibilityRole="header" style={styles.title}>
        TK Money
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F5FAF7',
  },
  title: {
    color: '#14362A',
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
  },
});
