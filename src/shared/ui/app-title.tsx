import type { PropsWithChildren } from 'react';
import { StyleSheet, Text } from 'react-native';

import { colors } from '../theme/colors';

export function AppTitle({ children }: PropsWithChildren) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  title: {
    color: colors.heading,
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
  },
});
