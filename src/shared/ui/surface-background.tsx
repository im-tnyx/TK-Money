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
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const glass = resolvedSurfaceStyle === 'glass';
  const backgroundColor = glass
    ? variant === 'card' ? colors.surfaceGlassCard : colors.surfaceGlass
    : resolvedSurfaceStyle === 'tinted' ? colors.surfaceTinted : colors.surface;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, variant === 'card' && styles.card]}
    >
      {glass && supportsAndroidSurfaceBlur && (
        <BlurTargetView
          ref={blurTarget}
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: colors.surfaceGlassBackdrop,
              backgroundImage: `linear-gradient(110deg, ${colors.canvas}, ${colors.surfaceGlassBackdrop})`,
            },
          ]}
        />
      )}
      {glass && (
        <BlurView
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={36}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor }]} />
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
  border: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
