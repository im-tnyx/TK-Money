import { useEffect, useState } from 'react';
import type { TextStyle } from 'react-native';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { accentOptions } from '../../shared/theme/accent-color';
import { appFonts, resolveFontStyle } from '../../shared/theme/app-font';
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
  busy?: boolean;
  optionStyle?: TextStyle;
  onPress: () => void;
};

export function useAppearanceOptions(group: PreferenceGroupName) {
  const {
    colors, isDark, isReady, isSaving, mode, setMode, surfaceStyle, resolvedSurfaceStyle, setSurfaceStyle,
    accentColor, setAccentColor, requestedFont, resolvedFont, fontLoadStatus, loadedFonts, setFont, preloadFonts,
  } = useAppTheme();
  const [saveError, setSaveError] = useState<PreferenceGroupName | null>(null);
  // Freeze font previews for this mounted sheet; preloading must not reflow its labels.
  const [previewFonts] = useState(() => loadedFonts);
  useEffect(() => {
    if (group === 'font' && isReady) preloadFonts();
  }, [group, isReady, preloadFonts]);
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
    write: (next: Value) => Promise<void>,
  ): AppearanceOptionRow[] {
    return values.map((option) => {
      const selected = isReady && value === option;
      return {
        key: option, label: labels[option], selected,
        onPress: () => select(selected, () => write(option)),
      };
    });
  }

  const optionRows = group === 'theme' ? rows(themeModes, themeModeLabels, mode, setMode)
    : group === 'surface' ? rows(surfaceStyles, surfaceStyleLabels, surfaceStyle, setSurfaceStyle)
    : group === 'font' ? appFonts.map((option): AppearanceOptionRow => ({
      key: option, label: appFontLabels[option], selected: isReady && resolvedFont === option,
      busy: requestedFont === option && fontLoadStatus === 'loading',
      optionStyle: resolveFontStyle(option, '600', previewFonts.includes(option)),
      // The applied radio may also cancel another pending request; the manager deduplicates same requests and retries failures.
      onPress: () => { if (!disabled) { tap(); void setFont(option); } },
    }))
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
