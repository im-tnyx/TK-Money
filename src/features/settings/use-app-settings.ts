import { useCallback, useState } from 'react';
import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accentColorLabels, appFontLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';
import { settingsBackAction } from './settings-navigation';
import type { PreferenceGroupName, SettingsAppearanceRow } from './settings-types';

export function useAppSettings() {
  const router = useRouter();
  const { accentColor, isReady, isSaving, mode, surfaceStyle, resolvedFont } = useAppTheme();
  const [activeGroup, setActiveGroup] = useState<PreferenceGroupName | null>(null);
  const [hapticSaveError, setHapticSaveError] = useState(false);
  const {
    enabled: hapticsEnabled, isReady: hapticsReady, isSaving: hapticsSaving,
    hasReadError: hapticReadError, retryRead: retryHapticRead,
    setEnabled: setHapticsEnabled, tap,
  } = useHapticFeedback();
  const hapticsOn = hapticsReady && hapticsEnabled;
  const hapticValue = hapticReadError ? 'Unavailable' : hapticsReady ? (hapticsEnabled ? 'On' : 'Off') : 'Loading…';

  function toggleHaptics() {
    setHapticSaveError(false);
    void setHapticsEnabled(!hapticsEnabled).catch(() => setHapticSaveError(true));
  }

  usePreventRemove(activeGroup !== null, () => {
    if (settingsBackAction(activeGroup, isSaving) === 'dismiss') setActiveGroup(null);
  });
  useFocusEffect(useCallback(() => () => setActiveGroup(null), []));

  function goBack() {
    const action = settingsBackAction(activeGroup, isSaving);
    if (action === 'dismiss') setActiveGroup(null);
    if (action === 'navigate') router.back();
  }

  function openGroup(group: PreferenceGroupName) {
    tap();
    setActiveGroup(group);
  }

  function dismissSheet() {
    if (!isSaving) setActiveGroup(null);
  }

  function pressDismissSheet() {
    tap();
    dismissSheet();
  }

  const options: SettingsAppearanceRow[] = [
    { group: 'theme', title: 'Theme', value: themeModeLabels[mode] },
    { group: 'surface', title: 'Surface style', value: surfaceStyleLabels[surfaceStyle] },
    { group: 'accent', title: 'Accent color', value: accentColorLabels[accentColor] },
    { group: 'font', title: 'Font', value: appFontLabels[resolvedFont] },
  ];

  return {
    screenProps: {
      isReady, isSaving, activeGroup, appearanceCards: [options.slice(0, 2), options.slice(2)],
      hapticsOn, hapticsReady, hapticsSaving, hapticValue, hapticReadError, hapticSaveError,
      goBack, openGroup, toggleHaptics, retryHapticRead: () => { void retryHapticRead(); },
    },
    sheetProps: { group: activeGroup, isSaving, onDismiss: dismissSheet, onPressDismiss: pressDismissSheet },
  };
}
