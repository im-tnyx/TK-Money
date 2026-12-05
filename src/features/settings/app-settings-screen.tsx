import { useCallback, useState } from 'react';
import { useFocusEffect, usePreventRemove, useRouter } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { accentColorLabels, appFontLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';
import type { PreferenceGroupName } from './appearance-options';
import { AppearanceSheet } from './appearance-sheet';
import { FontStatusNotice } from './font-status-notice';
import { SettingsScaffold } from './settings-scaffold';
import { settingsBackAction } from './settings-navigation';

export function AppSettingsScreen() {
  const router = useRouter();
  const { accentColor, colors, isReady, isSaving, mode, resolvedSurfaceStyle, surfaceStyle, font, fontStyle } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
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

  const options: { group: PreferenceGroupName; title: string; value: string }[] = [
    { group: 'theme', title: 'Theme', value: themeModeLabels[mode] },
    { group: 'surface', title: 'Surface style', value: surfaceStyleLabels[surfaceStyle] },
    { group: 'accent', title: 'Accent color', value: accentColorLabels[accentColor] },
    { group: 'font', title: 'Font', value: appFontLabels[font] },
  ];

  return (
    <SettingsScaffold
      title="App settings"
      onBack={goBack}
      overlay={<AppearanceSheet group={activeGroup} onClose={() => setActiveGroup(null)} />}
    >
      <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>
        Appearance
      </Text>
      {[options.slice(0, 2), options.slice(2)].map((cardOptions, cardIndex) => (
        <View key={cardIndex} style={styles.card}>
          <SurfaceBackground />
          {cardOptions.map(({ group, title, value }, index) => (
            <View key={group}>
              {index > 0 && <View style={[styles.separator, { backgroundColor: glass ? colors.surfaceLiquidBorder : colors.surfaceBorder }]} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${isReady ? value : 'Loading'}`}
                accessibilityHint={`Opens ${title.toLowerCase()} options`}
                accessibilityState={{ disabled: !isReady || isSaving, expanded: activeGroup === group }}
                disabled={!isReady || isSaving}
                onPress={() => { tap(); setActiveGroup(group); }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>{title}</Text>
                {group === 'accent' && isReady && (
                  <View accessible={false} style={[styles.accentDot, { backgroundColor: colors.accent }]} />
                )}
                <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>
                  {isReady ? value : 'Loading…'}
                </Text>
                <View style={[styles.chevron, { borderColor: colors.textSecondary }]} />
              </Pressable>
            </View>
          ))}
        </View>
      ))}
      <FontStatusNotice />
      <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>
        Interaction
      </Text>
      <View style={styles.card}>
        <SurfaceBackground />
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={`Haptic feedback, ${hapticValue}`}
          accessibilityState={{ checked: hapticsOn, disabled: !hapticsReady || hapticsSaving }}
          disabled={!hapticsReady || hapticsSaving}
          onPress={toggleHaptics}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>Haptic feedback</Text>
          <View style={[styles.toggleTrack, { backgroundColor: hapticsOn ? colors.accent : colors.surfaceBorder }]}>
            <View style={[styles.toggleThumb, { backgroundColor: hapticsOn ? colors.toggleThumbOn : colors.toggleThumbOff }, hapticsOn && styles.toggleThumbOn]} />
          </View>
        </Pressable>
      </View>
      {hapticReadError && (
        <Pressable accessibilityRole="button" accessibilityLabel="Couldn’t load haptic feedback. Tap to retry." accessibilityLiveRegion="polite" onPress={() => { void retryHapticRead(); }}>
          <Text style={[styles.feedback, fontStyle('400'), { color: colors.textPrimary }]}>
            Couldn’t load haptic feedback. Tap to retry.
          </Text>
        </Pressable>
      )}
      {hapticSaveError && (
        <Pressable accessibilityRole="button" accessibilityLabel="Couldn’t save haptic feedback. Tap to retry." accessibilityLiveRegion="polite" onPress={toggleHaptics}>
          <Text style={[styles.feedback, fontStyle('400'), { color: colors.textPrimary }]}>
            Couldn’t save haptic feedback. Tap to retry.
          </Text>
        </Pressable>
      )}
    </SettingsScaffold>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 12, minHeight: 56, paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: 14 },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: layout.cardHorizontalPadding },
  pressed: { opacity: 0.75 },
  label: { flex: 1, ...typographyTokens.bodyEmphasis },
  value: { flexShrink: 1, ...typographyTokens.secondary },
  accentDot: { width: 12, height: 12, borderRadius: 6 },
  toggleTrack: { width: 42, height: 26, borderRadius: 13, padding: 3 },
  toggleThumb: { width: 20, height: 20, borderRadius: 10 },
  toggleThumbOn: { transform: [{ translateX: 16 }] },
  feedback: { ...typographyTokens.secondary },
  chevron: {
    width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5,
    transform: [{ rotate: I18nManager.isRTL ? '225deg' : '45deg' }],
  },
});
