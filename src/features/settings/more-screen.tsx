import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { themeModeLabels } from './theme-mode-labels';

export function MoreScreen() {
  const { colors, isReady, mode } = useAppTheme();

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <Link href="/more/appearance" asChild>
        <Pressable
          style={({ pressed }) => [
            styles.row,
            { backgroundColor: colors.surface, opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <Text style={[styles.label, { color: colors.textPrimary }]}>Appearance</Text>
          {isReady && (
            <Text style={[styles.value, { color: colors.textSecondary }]}>{themeModeLabels[mode]}</Text>
          )}
        </Pressable>
      </Link>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, paddingTop: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  label: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
  value: { flexShrink: 1, fontSize: 14 },
});
