import { useState } from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { accentColorLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';
import type { PreferenceGroupName } from './appearance-options';
import { AppearanceSheet } from './appearance-sheet';

export function MoreScreen() {
  const { accentColor, colors, isReady, isSaving, mode, surfaceStyle } = useAppTheme();
  const [activeGroup, setActiveGroup] = useState<PreferenceGroupName | null>(null);
  const options: { group: PreferenceGroupName; title: string; value: string }[] = [
    { group: 'theme', title: 'Theme', value: themeModeLabels[mode] },
    { group: 'surface', title: 'Surface style', value: surfaceStyleLabels[surfaceStyle] },
    { group: 'accent', title: 'Accent color', value: accentColorLabels[accentColor] },
  ];

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <SurfaceBackground />
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>
            Appearance
          </Text>
          {options.map(({ group, title, value }, index) => (
            <View key={group}>
              {index > 0 && <View style={[styles.separator, { backgroundColor: colors.surfaceBorder }]} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${isReady ? value : 'Loading'}`}
                accessibilityHint={`Opens ${title.toLowerCase()} options`}
                accessibilityState={{ disabled: !isReady || isSaving, expanded: activeGroup === group }}
                disabled={!isReady || isSaving}
                onPress={() => setActiveGroup(group)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={[styles.label, { color: colors.textPrimary }]}>{title}</Text>
                <Text style={[styles.value, { color: colors.textSecondary }]}>
                  {isReady ? value : 'Loading…'}
                </Text>
                <View style={[styles.chevron, { borderColor: colors.textSecondary }]} />
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
      <AppearanceSheet group={activeGroup} onClose={() => setActiveGroup(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, paddingTop: 16 },
  card: { borderRadius: 12, overflow: 'hidden' },
  heading: { fontSize: 14, fontWeight: '700', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 },
  row: {
    flexDirection: 'row', alignItems: 'center', columnGap: 12,
    minHeight: 56, paddingHorizontal: 16, paddingVertical: 14,
  },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  pressed: { opacity: 0.75 },
  label: { flex: 1, fontSize: 16, fontWeight: '600' },
  value: { flexShrink: 1, fontSize: 14 },
  chevron: {
    width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5,
    transform: [{ rotate: I18nManager.isRTL ? '225deg' : '45deg' }],
  },
});
