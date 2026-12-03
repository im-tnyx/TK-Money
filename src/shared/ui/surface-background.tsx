import { useRef, type ComponentRef } from 'react';
import { BlurTargetView, BlurView } from 'expo-blur';
import { StyleSheet, View } from 'react-native';

import { supportsAndroidSurfaceBlur } from '../../platform/use-surface-blur';
import { useAppTheme } from '../theme/theme-provider';

type SurfaceBackgroundProps = {
  variant?: 'bar' | 'card';
  borderEdge?: 'top' | 'bottom';
};

export function SurfaceBackground({ variant = 'card', borderEdge }: SurfaceBackgroundProps) {
  const { colors, isDark, resolvedSurfaceStyle } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const backgroundColor = glass
    ? variant === 'card' ? colors.surfaceGlassCard : colors.surfaceGlass
    : colors.surface;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, variant === 'card' && styles.card]}
    >
      {glass && supportsAndroidSurfaceBlur && (
        <BlurTargetView
          ref={blurTarget}
          style={[StyleSheet.absoluteFill, styles.liquidBackdrop, { backgroundColor: colors.surfaceGlassBackdrop }]}
        />
      )}
      {glass && (
        <BlurView
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={76}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor }]} />
      {glass && <View pointerEvents="none" style={[styles.reflection, { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.36)' }]} />}
      {borderEdge && (
        <View
          style={[
            styles.border,
            borderEdge === 'top' ? styles.top : styles.bottom,
            { backgroundColor: colors.surfaceBorder },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  card: { borderRadius: 12 },
  liquidBackdrop: { backgroundImage: 'linear-gradient(110deg, rgba(255,255,255,0.82), rgba(113,175,210,0.9), rgba(214,150,167,0.74))' },
  reflection: { position: 'absolute', left: 0, right: 0, top: 0, height: 1 },
  border: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
