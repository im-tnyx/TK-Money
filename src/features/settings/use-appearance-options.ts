import { useState } from 'react';
import type { TextStyle } from 'react-native';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { accentOptions } from '../../shared/theme/accent-color';
import { appFonts } from '../../shared/theme/app-font';
import { surfaceStyles } from '../../shared/theme/surface-style';
import { themeModes } from '../../shared/theme/theme-mode';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveThemeColors } from '../../shared/theme/tokens';
import { accentColorLabels, appFontLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';
import { selectAppearanceOption } from './appearance-selection';
import type { PreferenceGroupName } from './settings-types';

export type AppearanceOptionRow = {
  key: string;
  label: string;
  selected: boolean;
  optionStyle?: TextStyle;
  onPress: () => void;
};

export function useAppearanceOptions(group: PreferenceGroupName) {
  const {
    colors, isDark, isReady, isSaving, mode, setMode, surfaceStyle, resolvedSurfaceStyle, setSurfaceStyle,
    accentColor, setAccentColor, font, setFont, fontStyleForOption,
  } = useAppTheme();
  const [saveError, setSaveError] = useState<PreferenceGroupName | null>(null);
  const { tap } = useHapticFeedback();
  const disabled = !isReady || isSaving;
  const resolvedTheme = isDark ? 'dark' : 'light';

  function select(selected: boolean, write: () => Promise<void>) {
    void selectAppearanceOption({
      disabled, selected, tap, write,
      clearSaveError: () => setSaveError(null),
      reportSaveError: () => setSaveError(group),
    });
  }

  function rows<Value extends string>(
    values: readonly Value[], labels: Record<Value, string>, value: Value,
    write: (next: Value) => Promise<void>, optionStyle?: (next: Value) => TextStyle,
  ): AppearanceOptionRow[] {
    return values.map((option) => {
      const selected = isReady && value === option;
      return {
        key: option, label: labels[option], selected, optionStyle: optionStyle?.(option),
        onPress: () => select(selected, () => write(option)),
      };
    });
  }

  const optionRows = group === 'theme' ? rows(themeModes, themeModeLabels, mode, setMode)
    : group === 'surface' ? rows(surfaceStyles, surfaceStyleLabels, surfaceStyle, setSurfaceStyle)
    : group === 'font' ? rows(appFonts, appFontLabels, font, setFont, (option) => fontStyleForOption(option, '600'))
    : [];

  const swatches = group === 'accent' ? accentOptions.map((option) => {
    const selected = isReady && accentColor === option;
    return {
      key: option, label: accentColorLabels[option], selected,
      color: selected ? colors.accent : resolveThemeColors(resolvedTheme, option).accent,
      onPress: () => select(selected, () => setAccentColor(option)),
    };
  }) : [];

  return {
    group, disabled, rows: optionRows, swatches, saveFailed: saveError === group,
    showSolidFallback: group === 'surface' && surfaceStyle === 'glass' && resolvedSurfaceStyle === 'solid',
  };
}
