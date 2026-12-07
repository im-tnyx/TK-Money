import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, layout, selectionBorder, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { SelectionControl } from '../../shared/ui/selection-control';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { FontStatusNotice } from './font-status-notice';
import type { AppearanceOptionRow, useAppearanceOptions } from './use-appearance-options';

function PreferenceGroup({ options, disabled, saveFailed }: {
  options: readonly AppearanceOptionRow[];
  disabled: boolean;
  saveFailed: boolean;
}) {
  const { colors, fontStyle } = useAppTheme();

  return (
    <View style={styles.group}>
      {options.map(({ key, label, selected, busy, optionStyle, onPress }) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityState={{ checked: selected, disabled, busy }}
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <SurfaceBackground />
          <Text style={[styles.label, optionStyle ?? fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
          <SelectionControl selected={selected} />
        </Pressable>
      ))}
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

export function AppearanceOptions({ group, disabled, rows, swatches, saveFailed, showSolidFallback }: ReturnType<typeof useAppearanceOptions>) {
  const { colors, fontStyle } = useAppTheme();

  return (
    <View style={styles.content}>
      {group !== 'accent' && <PreferenceGroup options={rows} disabled={disabled} saveFailed={saveFailed} />}
      {group === 'font' && <FontStatusNotice />}
      {showSolidFallback && (
        <Text accessibilityLiveRegion="polite" style={[styles.feedback, fontStyle('400'), { color: colors.textSecondary }]}>
          Showing Solid while blur is unavailable.
        </Text>
      )}
      {group === 'accent' && <View style={styles.group}>
        <View style={styles.swatchList}>
          {swatches.map(({ key, label, selected, color: swatch, onPress }) => (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={onPress}
              style={({ pressed }) => [styles.swatchButton, pressed && styles.pressed]}
            >
              <View style={[styles.swatchRing, { borderColor: selected ? swatch : colors.surfaceBorder, borderWidth: selected ? selectionBorder.selected : selectionBorder.unselected }]}>
                <View style={[styles.swatch, { backgroundColor: swatch }]}>
                  {selected && <MaterialSymbol name="check" size={iconTokens.swatchCheck} color={colors.canvas} />}
                </View>
              </View>
              <Text style={[styles.swatchLabel, fontStyle('400'), { color: colors.textPrimary }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {saveFailed && <SaveError />}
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
  feedback: { ...typographyTokens.secondary, marginTop: 4 },
  swatchList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatchButton: { flexGrow: 1, minWidth: 48, minHeight: 62, alignItems: 'center', gap: 4 },
  swatchRing: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  swatch: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  swatchLabel: { ...typographyTokens.caption, textAlign: 'center' },
});
