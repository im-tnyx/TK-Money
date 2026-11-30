import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { accentOptions } from '../../shared/theme/accent-color';
import { surfaceStyles } from '../../shared/theme/surface-style';
import { themeModes } from '../../shared/theme/theme-mode';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveThemeColors } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { accentColorLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';

type PreferenceGroupName = 'theme' | 'surface' | 'accent';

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
            <View style={[styles.radio, { borderColor: selected ? colors.accent : colors.textSecondary }]}>
              {selected && <View style={[styles.dot, { backgroundColor: colors.accent }]} />}
            </View>
          </Pressable>
        );
      })}
      {saveFailed && <SaveError />}
    </View>
  );
}

function SaveError() {
  const { colors } = useAppTheme();
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.feedback, { color: colors.textPrimary }]}
    >
      Couldn’t save your selection. Select an option to try again.
    </Text>
  );
}

export function AppearanceScreen() {
  const {
    colors, isDark, isReady, isSaving, mode, setMode, surfaceStyle, resolvedSurfaceStyle, setSurfaceStyle,
    accentColor, setAccentColor,
  } = useAppTheme();
  const [saveError, setSaveError] = useState<PreferenceGroupName | null>(null);
  const disabled = !isReady || isSaving;
  const resolvedTheme = isDark ? 'dark' : 'light';

  async function choose(group: PreferenceGroupName, write: () => Promise<void>) {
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
        <View style={styles.group}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary }]}>
            Accent color
          </Text>
          <View style={styles.swatchList}>
            {accentOptions.map((option) => {
              const selected = isReady && accentColor === option;
              const swatch = resolveThemeColors(resolvedTheme, option).accent;
              const label = accentColorLabels[option];

              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: selected, disabled }}
                  disabled={disabled}
                  onPress={() => {
                    if (!selected) void choose('accent', () => setAccentColor(option));
                  }}
                  style={({ pressed }) => [styles.swatchButton, pressed && styles.pressed]}
                >
                  <View style={[styles.swatchRing, { borderColor: selected ? swatch : 'transparent' }]}>
                    <View style={[styles.swatch, { backgroundColor: swatch }]}>
                      {selected && <Text style={[styles.check, { color: colors.canvas }]}>✓</Text>}
                    </View>
                  </View>
                  <Text style={[styles.swatchLabel, { color: colors.textPrimary }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          {saveError === 'accent' && <SaveError />}
        </View>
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
  swatchList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchButton: { flexGrow: 1, minWidth: 48, minHeight: 62, alignItems: 'center', gap: 4 },
  swatchRing: { padding: 3, borderWidth: 2, borderRadius: 24 },
  swatch: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  check: { fontSize: 16, fontWeight: '700' },
  swatchLabel: { fontSize: 12, textAlign: 'center' },
});
