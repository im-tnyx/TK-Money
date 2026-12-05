import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SettingsIcon } from '../../shared/ui/settings-icon';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { SettingsScaffold } from './settings-scaffold';
import { createSettingsNavigationGate } from './settings-navigation';

export function MoreScreen() {
  const router = useRouter();
  const { colors, fontStyle } = useAppTheme();
  const { tap } = useHapticFeedback();
  const navigationGate = useRef(createSettingsNavigationGate());

  useFocusEffect(useCallback(() => { navigationGate.current.reset(); }, []));

  return (
    <SettingsScaffold title="More">
      <View style={styles.card}>
        <SurfaceBackground />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="App settings"
          accessibilityHint="Opens application settings"
          onPress={() => { navigationGate.current.open(() => router.push('/(tabs)/more/settings'), tap); }}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <SettingsIcon color={colors.textPrimary} />
          <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>App settings</Text>
          <View style={[styles.chevron, { borderColor: colors.textSecondary }]} />
        </Pressable>
      </View>
    </SettingsScaffold>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', columnGap: 12, minHeight: 56, paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: 14 },
  pressed: { opacity: 0.75 },
  label: { flex: 1, ...typographyTokens.bodyEmphasis },
  chevron: {
    width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5,
    transform: [{ rotate: I18nManager.isRTL ? '225deg' : '45deg' }],
  },
});
