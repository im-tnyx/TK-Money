import { useRef, type ComponentRef } from 'react';
import { BlurTargetView, BlurView } from 'expo-blur';
import { Platform, StyleSheet, View } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { useBackdropTarget } from './backdrop-target';

type SurfaceBackgroundProps = {
  variant?: 'bar' | 'card';
  borderEdge?: 'top' | 'bottom';
};

export function SurfaceBackground({ variant = 'card', borderEdge }: SurfaceBackgroundProps) {
  const { colors, isDark, resolvedSurfaceStyle, glassEffect } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
  const blurTarget = useRef<ComponentRef<typeof View>>(null);
  const { target } = useBackdropTarget();
  const contentTarget = variant === 'bar' && borderEdge ? target : null;
  const translucent = glass && glassEffect === 'translucent';
  const nativeBlur = glass && glassEffect === 'native';
  const localTarget = nativeBlur && Platform.OS === 'android' && !contentTarget;
  const backgroundColor = glass
    ? variant === 'card' ? colors.surfaceGlassCard : colors.surfaceGlass
    : colors.surface;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.clip, variant === 'card' && styles.card]}
    >
      {localTarget && (
        <BlurTargetView
          ref={blurTarget}
          style={StyleSheet.absoluteFill}
        >
          {/* Android samples the target's children, not its outer background.
              Cover the window's clear color before drawing the ambient tint. */}
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colors.canvas, backgroundImage: colors.surfaceGlassAmbient },
            ]}
          />
        </BlurTargetView>
      )}
      {nativeBlur && (
        <BlurView
          blurTarget={Platform.OS === 'android' ? contentTarget ?? blurTarget : undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={36}
          tint={isDark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: translucent ? colors.surfaceGlassFallback : backgroundColor }]} />
      {(translucent || localTarget) && <View style={[StyleSheet.absoluteFill, { backgroundImage: colors.surfaceGlassSheen }]} />}
      {glass && <View pointerEvents="none" style={[styles.reflection, { backgroundColor: colors.surfaceGlassRim }]} />}
      {glass && variant === 'card' && (
        <View style={[StyleSheet.absoluteFill, styles.card, { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.surfaceGlassRim }]} />
      )}
      {borderEdge && (
        <View
          style={[
            styles.border,
            borderEdge === 'top' ? styles.top : styles.bottom,
            { backgroundColor: glass ? colors.surfaceGlassRim : colors.surfaceBorder },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  card: { borderRadius: 12 },
  reflection: { position: 'absolute', left: 0, right: 0, top: 0, height: 1 },
  border: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
