import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { surfaceStyles } from '../../shared/theme/surface-style';
import { themeModes } from '../../shared/theme/theme-mode';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { surfaceStyleLabels, themeModeLabels } from './appearance-labels';

type PreferenceGroupProps<Value extends string> = {
  title: string;
  options: readonly Value[];
  labels: Record<Value, string>;
  value: Value | undefined;
  disabled: boolean;
  saveFailed: boolean;
  onChange: (value: Value) => void;
};

function PreferenceGroup<Value extends string>({
  title, options, labels, value, disabled, saveFailed, onChange,
}: PreferenceGroupProps<Value>) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary }]}>
        {title}
      </Text>
      {options.map((option) => {
        const selected = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (!selected) onChange(option);
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <SurfaceBackground />
            <Text style={[styles.label, { color: colors.textPrimary }]}>{labels[option]}</Text>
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
          style={[styles.feedback, { color: colors.textPrimary }]}
        >
          Couldn’t save your selection. Select an option to try again.
        </Text>
      )}
    </View>
  );
}

export function AppearanceScreen() {
  const {
    colors, isReady, isSaving, mode, setMode, surfaceStyle, resolvedSurfaceStyle, setSurfaceStyle,
  } = useAppTheme();
  const [saveError, setSaveError] = useState<'theme' | 'surface' | null>(null);
  const disabled = !isReady || isSaving;

  async function choose(group: 'theme' | 'surface', write: () => Promise<void>) {
    if (disabled) return;
    setSaveError(null);
    try {
      await write();
    } catch {
      setSaveError(group);
    }
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <PreferenceGroup
          title="Theme"
          options={themeModes}
          labels={themeModeLabels}
          value={isReady ? mode : undefined}
          disabled={disabled}
          saveFailed={saveError === 'theme'}
          onChange={(next) => void choose('theme', () => setMode(next))}
        />
        <PreferenceGroup
          title="Surface style"
          options={surfaceStyles}
          labels={surfaceStyleLabels}
          value={isReady ? surfaceStyle : undefined}
          disabled={disabled}
          saveFailed={saveError === 'surface'}
          onChange={(next) => void choose('surface', () => setSurfaceStyle(next))}
        />
        {surfaceStyle === 'glass' && resolvedSurfaceStyle === 'solid' && (
          <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: colors.textSecondary }]}>
            Showing Solid while blur is unavailable.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, paddingTop: 16, gap: 20 },
  group: { gap: 8 },
  heading: { fontSize: 14, fontWeight: '700' },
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
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  feedback: { fontSize: 14, marginTop: 4 },
});
