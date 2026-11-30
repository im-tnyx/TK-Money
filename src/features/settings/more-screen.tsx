import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { accentColorLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';

export function MoreScreen() {
  const { accentColor, colors, isReady, mode, surfaceStyle } = useAppTheme();

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <Link href="/more/appearance" asChild>
        <Pressable
          style={({ pressed }) => [
            styles.row,
            pressed && styles.pressed,
          ]}
        >
          <SurfaceBackground />
          <Text style={[styles.label, { color: colors.textPrimary }]}>Appearance</Text>
          {isReady && (
            <Text style={[styles.value, { color: colors.textSecondary }]}>
              {themeModeLabels[mode]} · {surfaceStyleLabels[surfaceStyle]} · {accentColorLabels[accentColor]}
            </Text>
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
  },
  pressed: { opacity: 0.75 },
  label: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
  value: { flexShrink: 1, fontSize: 14 },
});
