import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { themeModes, type ThemeMode } from '../../shared/theme/theme-mode';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { themeModeLabels } from './theme-mode-labels';

export function AppearanceScreen() {
  const { colors, isReady, isSavingMode, mode, setMode } = useAppTheme();
  const [saveFailed, setSaveFailed] = useState(false);
  const disabled = !isReady || isSavingMode;

  async function selectMode(nextMode: ThemeMode) {
    if (disabled || nextMode === mode) return;
    setSaveFailed(false);
    try {
      await setMode(nextMode);
    } catch {
      setSaveFailed(true);
    }
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        {themeModes.map((option) => {
          const selected = isReady && mode === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => void selectMode(option)}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: colors.surface, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Text style={[styles.label, { color: colors.textPrimary }]}>{themeModeLabels[option]}</Text>
              <View style={[styles.radio, { borderColor: selected ? colors.textPrimary : colors.textSecondary }]}>
                {selected && <View style={[styles.dot, { backgroundColor: colors.textPrimary }]} />}
              </View>
            </Pressable>
          );
        })}
        {saveFailed && (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.error, { color: colors.textPrimary }]}
          >
            Couldn’t save your appearance. Select an option to try again.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, paddingTop: 16, gap: 8 },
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
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  error: { fontSize: 14, marginTop: 4 },
});
