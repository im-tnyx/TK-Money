import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { AppearanceOptions, type PreferenceGroupName } from './appearance-options';

export function AppearanceSheet({ group, onClose }: {
  group: PreferenceGroupName | null;
  onClose: () => void;
}) {
  const { colors, isSaving, resolvedSurfaceStyle, fontStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { tap } = useHapticFeedback();
  const glass = resolvedSurfaceStyle === 'glass';
  const title = group === 'theme' ? 'Theme' : group === 'surface' ? 'Surface style' : group === 'font' ? 'Font' : 'Accent color';

  function dismiss() {
    if (!isSaving) onClose();
  }

  return (
    <Modal
      visible={group !== null}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={dismiss}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.overlay, { backgroundColor: glass ? colors.sheetBackdropLiquid : colors.sheetBackdropSolid }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close appearance options"
          accessibilityState={{ disabled: isSaving }}
          disabled={isSaving}
          onPress={() => { tap(); dismiss(); }}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          onAccessibilityEscape={dismiss}
          style={[
            styles.sheet,
            { backgroundColor: glass ? 'transparent' : colors.canvas,
              marginTop: insets.top + 16,
              paddingLeft: Math.max(20, insets.left), paddingRight: Math.max(20, insets.right),
              paddingBottom: Math.max(20, insets.bottom) },
          ]}
        >
          {glass && <SurfaceBackground variant="sheet" />}
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, fontStyle('600'), { color: colors.textPrimary }]}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isSaving }}
              disabled={isSaving}
              onPress={() => { tap(); dismiss(); }}
              style={({ pressed }) => [styles.done, pressed && styles.pressed]}
            >
              <Text style={[styles.doneLabel, fontStyle('600'), { color: colors.accent }]}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            {group && <AppearanceOptions key={group} group={group} />}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: surfaceShape.cornerRadius, borderTopRightRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  header: { minHeight: 56, flexDirection: 'row', alignItems: 'center', columnGap: 16 },
  title: { flex: 1, ...typographyTokens.sheetTitle },
  done: { minHeight: 48, minWidth: 48, justifyContent: 'center' },
  doneLabel: { ...typographyTokens.button, textAlign: 'right' },
  pressed: { opacity: 0.65 },
  content: { paddingBottom: 8 },
});
