import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { settingsLayoutTokens, typographyTokens } from '../../shared/theme/tokens';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { FontStatusNotice } from './font-status-notice';
import { ToggleIndicator } from '../../shared/ui/toggle';
import { SettingsScaffold } from './settings-scaffold';
import type { useAppSettings } from './use-app-settings';

type AppSettingsScreenProps = ReturnType<typeof useAppSettings>['screenProps'] & { overlay: ReactNode };

export function AppSettingsScreen({
  isReady, isSaving, activeGroup, appearanceCards,
  hapticsOn, hapticsReady, hapticsSaving, hapticValue, hapticReadError, hapticSaveError,
  goBack, openGroup, toggleHaptics, retryHapticRead, overlay,
}: AppSettingsScreenProps) {
  const { colors, fontStyle } = useAppTheme();

  return (
    <SettingsScaffold
      title="App settings"
      onBack={goBack}
      overlay={overlay}
    >
      <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>
        Appearance
      </Text>
      {appearanceCards.map((cardOptions, cardIndex) => (
        <Card key={cardIndex}>
          {cardOptions.map(({ group, title, value }, index) => (
            <SelectionRow key={group} label={title} value={isReady ? value : 'Loading…'}
              accessibilityLabel={`${title}, ${isReady ? value : 'Loading'}`}
              accessibilityHint={`Opens ${title.toLowerCase()} options`}
              disabled={!isReady || isSaving} expanded={activeGroup === group} dropdown separator={index > 0}
              feedback="subtle" onPress={() => openGroup(group)}
              valueLeading={group === 'accent' && isReady
                ? <View accessible={false} style={[styles.accentDot, { backgroundColor: colors.accent }]} /> : undefined} />
          ))}
        </Card>
      ))}
      <FontStatusNotice />
      <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>
        Interaction
      </Text>
      <Card>
        <SelectionRow label="Haptic feedback" accessibilityRole="switch"
          accessibilityLabel={`Haptic feedback, ${hapticValue}`}
          checked={hapticsOn} disabled={!hapticsReady || hapticsSaving}
          feedback="subtle" showChevron={false} onPress={toggleHaptics}
          trailing={<ToggleIndicator value={hapticsOn} />} />
      </Card>
      {hapticReadError && (
        <Pressable accessibilityRole="button" accessibilityLabel="Couldn’t load haptic feedback. Tap to retry." accessibilityLiveRegion="polite" onPress={retryHapticRead}>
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
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  accentDot: { width: settingsLayoutTokens.accentDotSize, height: settingsLayoutTokens.accentDotSize, borderRadius: settingsLayoutTokens.accentDotRadius },
  feedback: { ...typographyTokens.secondary },

});
