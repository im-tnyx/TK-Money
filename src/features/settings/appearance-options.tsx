import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { accentOptions } from '../../shared/theme/accent-color';
import { appFonts } from '../../shared/theme/app-font';
import { surfaceStyles } from '../../shared/theme/surface-style';
import { themeModes } from '../../shared/theme/theme-mode';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, resolveThemeColors, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { accentColorLabels, appFontLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';
import { FontStatusNotice } from './font-status-notice';

export type PreferenceGroupName = 'theme' | 'surface' | 'accent' | 'font';

type PreferenceGroupProps<Value extends string> = {
  options: readonly Value[];
  labels: Record<Value, string>;
  value: Value | undefined;
  disabled: boolean;
  saveFailed: boolean;
  onChange: (value: Value) => void;
  optionStyle?: (value: Value) => TextStyle;
};

function PreferenceGroup<Value extends string>({
  options, labels, value, disabled, saveFailed, onChange, optionStyle,
}: PreferenceGroupProps<Value>) {
  const { colors, fontStyle } = useAppTheme();
  const { tap } = useHapticFeedback();

  return (
    <View style={styles.group}>
      {options.map((option) => {
        const selected = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => {
              tap();
              if (!selected) onChange(option);
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <SurfaceBackground />
            <Text style={[styles.label, optionStyle?.(option) ?? fontStyle('600'), { color: colors.textPrimary }]}>{labels[option]}</Text>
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
  const { colors, fontStyle } = useAppTheme();
  return (
    <Text
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.feedback, fontStyle('400'), { color: colors.textPrimary }]}
    >
      Couldn’t save your selection. Select an option to try again.
    </Text>
  );
}

export function AppearanceOptions({ group }: { group: PreferenceGroupName }) {
  const {
    colors, isDark, isReady, isSaving, mode, setMode, surfaceStyle, resolvedSurfaceStyle, setSurfaceStyle,
    accentColor, setAccentColor, font, setFont, fontStyle, fontStyleForOption,
  } = useAppTheme();
  const [saveError, setSaveError] = useState<PreferenceGroupName | null>(null);
  const { tap } = useHapticFeedback();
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
    <View style={styles.content}>
      {group === 'theme' && <PreferenceGroup
        options={themeModes}
        labels={themeModeLabels}
        value={isReady ? mode : undefined}
        disabled={disabled}
        saveFailed={saveError === 'theme'}
        onChange={(next) => void choose('theme', () => setMode(next))}
      />}
      {group === 'surface' && <PreferenceGroup
        options={surfaceStyles}
        labels={surfaceStyleLabels}
        value={isReady ? surfaceStyle : undefined}
        disabled={disabled}
        saveFailed={saveError === 'surface'}
        onChange={(next) => void choose('surface', () => setSurfaceStyle(next))}
      />}
      {group === 'font' && <PreferenceGroup
        options={appFonts}
        labels={appFontLabels}
        value={isReady ? font : undefined}
        disabled={disabled}
        saveFailed={saveError === 'font'}
        onChange={(next) => void choose('font', () => setFont(next))}
        optionStyle={(option) => fontStyleForOption(option, '600')}
      />}
      {group === 'font' && <FontStatusNotice />}
      {group === 'surface' && surfaceStyle === 'glass' && resolvedSurfaceStyle === 'solid' && (
        <Text accessibilityLiveRegion="polite" style={[styles.feedback, fontStyle('400'), { color: colors.textSecondary }]}>
          Showing Solid while blur is unavailable.
        </Text>
      )}
      {group === 'accent' && <View style={styles.group}>
        <View style={styles.swatchList}>
          {accentOptions.map((option) => {
            const selected = isReady && accentColor === option;
            const swatch = selected ? colors.accent : resolveThemeColors(resolvedTheme, option).accent;
            const label = accentColorLabels[option];

            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityLabel={label}
                accessibilityState={{ checked: selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  tap();
                  if (!selected) void choose('accent', () => setAccentColor(option));
                }}
                style={({ pressed }) => [styles.swatchButton, pressed && styles.pressed]}
              >
                <View style={[styles.swatchRing, { borderColor: selected ? swatch : 'transparent' }]}>
                  <View style={[styles.swatch, { backgroundColor: swatch }]}>
                    {selected && <Text style={[styles.check, fontStyle('700'), { color: colors.canvas }]}>✓</Text>}
                  </View>
                </View>
                <Text style={[styles.swatchLabel, fontStyle('400'), { color: colors.textPrimary }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {saveError === 'accent' && <SaveError />}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  group: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: surfaceShape.cornerRadius,
    overflow: 'hidden',
    columnGap: 12,
    minHeight: 56,
    paddingHorizontal: layout.cardHorizontalPadding,
    paddingVertical: 12,
  },
  pressed: { opacity: 0.75 },
  label: { flexShrink: 1, ...typographyTokens.bodyEmphasis },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  feedback: { ...typographyTokens.secondary, marginTop: 4 },
  swatchList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchButton: { flexGrow: 1, minWidth: 48, minHeight: 62, alignItems: 'center', gap: 4 },
  swatchRing: { padding: 3, borderWidth: 2, borderRadius: 24 },
  swatch: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  check: { fontSize: 16, fontWeight: '700' },
  swatchLabel: { ...typographyTokens.caption, textAlign: 'center' },
});
