import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { BlurTargetView } from 'expo-blur';
import { useFocusEffect } from 'expo-router';
import { Animated, I18nManager, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { bottomNavigation, surfaceShape, topBar } from '../../shared/theme/tokens';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { useBackdropTarget } from '../../shared/ui/backdrop-target';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { TopBar } from '../../shared/ui/top-bar';
import { accentColorLabels, surfaceStyleLabels, themeModeLabels } from './appearance-labels';
import type { PreferenceGroupName } from './appearance-options';
import { AppearanceSheet } from './appearance-sheet';

export function MoreScreen() {
  const { accentColor, colors, isReady, isSaving, mode, resolvedSurfaceStyle, surfaceStyle, glassEffect } = useAppTheme();
  const insets = useSafeAreaInsets();
  const glass = resolvedSurfaceStyle === 'glass';
  const reduceMotion = useReduceMotion();
  const pullOffset = useRef(new Animated.Value(0)).current;
  const scrollOffset = useRef(0);
  const pullResponder = useMemo(() => {
    function release() {
      Animated.spring(pullOffset, {
        toValue: 0, stiffness: 220, damping: 24, mass: 0.7, useNativeDriver: true,
      }).start();
    }
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        Platform.OS === 'android' && !reduceMotion && scrollOffset.current <= 0
        && gesture.dy > 8 && gesture.dy > Math.abs(gesture.dx) * 1.5,
      onPanResponderGrant: () => pullOffset.stopAnimation(),
      onPanResponderMove: (_, gesture) => pullOffset.setValue(Math.min(56, Math.max(0, gesture.dy * 0.24))),
      onPanResponderRelease: release,
      onPanResponderTerminate: release,
    });
  }, [pullOffset, reduceMotion]);

  const [activeGroup, setActiveGroup] = useState<PreferenceGroupName | null>(null);
  const [hapticSaveError, setHapticSaveError] = useState(false);
  const { enabled: hapticsEnabled, isReady: hapticsReady, isSaving: hapticsSaving, setEnabled: setHapticsEnabled, tap } = useHapticFeedback();
  const hapticsOn = hapticsReady && hapticsEnabled;
  const hapticValue = hapticsReady ? (hapticsEnabled ? 'On' : 'Off') : 'Loading…';
  const backdropRef = useRef<ComponentRef<typeof View>>(null);
  const nativeTarget = Platform.OS === 'android' && glassEffect === 'native';
  const ScrollBackdrop = nativeTarget ? BlurTargetView : View;
  const { setTarget } = useBackdropTarget();
  useFocusEffect(useCallback(() => {
    if (!nativeTarget) return;
    setTarget(backdropRef);
    return () => setTarget(null);
  }, [nativeTarget, setTarget]));
  const options: { group: PreferenceGroupName; title: string; value: string }[] = [
    { group: 'theme', title: 'Theme', value: themeModeLabels[mode] },
    { group: 'surface', title: 'Surface style', value: surfaceStyleLabels[surfaceStyle] },
    { group: 'accent', title: 'Accent color', value: accentColorLabels[accentColor] },
  ];

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollBackdrop ref={backdropRef} style={styles.screen}>
        {nativeTarget && (
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]}
          />
        )}
        <ScrollView
          overScrollMode="never"
          onScroll={(event) => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          contentContainerStyle={styles.scrollContent}
        >
          <Animated.View
            {...pullResponder.panHandlers}
            style={[
              styles.content,
              { transform: [{ translateY: reduceMotion ? 0 : pullOffset }] },
              {
                paddingTop: topBar.height + insets.top + 16,
                paddingBottom: glass ? bottomNavigation.height + insets.bottom + 20 : 20,
              },
            ]}
          >
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>
              Appearance
            </Text>
            <View style={styles.card}>
              <SurfaceBackground />
              {options.map(({ group, title, value }, index) => (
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
                    <Text style={[styles.label, { color: colors.textPrimary }]}>{title}</Text>
                    <Text style={[styles.value, { color: colors.textSecondary }]}>
                      {isReady ? value : 'Loading…'}
                    </Text>
                    {group === 'accent' && isReady && (
                      <View accessible={false} style={[styles.accentDot, { backgroundColor: colors.accent }]} />
                    )}
                    <View style={[styles.chevron, { borderColor: colors.textSecondary }]} />
                  </Pressable>
                </View>
              ))}
            </View>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.textSecondary }]}>
              Interaction
            </Text>
            <View style={styles.card}>
              <SurfaceBackground />
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel={`Haptic feedback, ${hapticValue}`}
                accessibilityState={{ checked: hapticsOn, disabled: !hapticsReady || hapticsSaving }}
                disabled={!hapticsReady || hapticsSaving}
                onPress={() => {
                  setHapticSaveError(false);
                  void setHapticsEnabled(!hapticsEnabled).catch(() => setHapticSaveError(true));
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={[styles.label, { color: colors.textPrimary }]}>Haptic feedback</Text>
                <View style={[styles.toggleTrack, { backgroundColor: hapticsOn ? colors.accent : colors.surfaceBorder }]}>
                  <View style={[styles.toggleThumb, { backgroundColor: colors.controlThumb }, hapticsOn && styles.toggleThumbOn]} />
                </View>
              </Pressable>
            </View>
            {hapticSaveError && (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.feedback, { color: colors.textPrimary }]}>
                Couldn’t save haptic feedback. Tap to try again.
              </Text>
            )}
          </Animated.View>
        </ScrollView>
      </ScrollBackdrop>
      <View style={styles.topBar}>
        <TopBar title="More" />
      </View>
      <AppearanceSheet group={activeGroup} onClose={() => setActiveGroup(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1, padding: 20, paddingTop: 16, gap: 10 },
  card: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  heading: { fontSize: 14, fontWeight: '700', paddingHorizontal: 4 },
  row: {
    flexDirection: 'row', alignItems: 'center', columnGap: 12,
    minHeight: 56, paddingHorizontal: 16, paddingVertical: 14,
  },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  pressed: { opacity: 0.75 },
  label: { flex: 1, fontSize: 16, fontWeight: '600' },
  value: { flexShrink: 1, fontSize: 14 },
  accentDot: { width: 12, height: 12, borderRadius: 6 },
  toggleTrack: { width: 42, height: 26, borderRadius: 13, padding: 3 },
  toggleThumb: { width: 20, height: 20, borderRadius: 10 },
  toggleThumbOn: { transform: [{ translateX: 16 }] },
  feedback: { fontSize: 14 },
  chevron: {
    width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5,
    transform: [{ rotate: I18nManager.isRTL ? '225deg' : '45deg' }],
  },
});
