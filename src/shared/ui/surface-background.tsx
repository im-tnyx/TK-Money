import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View } from 'react-native';

import { surfaceShape, surfaceMaterialTokens } from '../theme/tokens';
import { resolveSurfaceMaterial, type SurfaceVariant } from '../theme/surface-material';
import { useAppTheme } from '../theme/theme-provider';
import { useBackdropTarget } from './backdrop-target';

type SurfaceBackgroundProps = {
  variant?: SurfaceVariant;
  borderEdge?: 'top' | 'bottom';
  /** Docked card surfaces retain top rounding but fill the bottom safe area. */
  cardCorners?: 'all' | 'top';
};

export function SurfaceBackground({ variant = 'card', borderEdge, cardCorners = 'all' }: SurfaceBackgroundProps) {
  const { colors, isDark, resolvedSurfaceStyle, glassEffect } = useAppTheme();
  const { target } = useBackdropTarget();
  // Only native in-window bars sample the registered Android scene.
  // Popup and sheet intentionally share the accepted overlay material profile.
  const contentTarget = variant === 'bar' && borderEdge ? target : null;
  const material = resolveSurfaceMaterial(variant, resolvedSurfaceStyle, glassEffect, Platform.OS, contentTarget?.current != null);
  const card = variant === 'card';
  const backgroundColor = colors[material.fillRole];

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, card && (cardCorners === 'top' ? styles.topCard : styles.card)]}>
      {material.nativeBlur && (
        <BlurView
          blurTarget={Platform.OS === 'android' ? contentTarget ?? undefined : undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={surfaceMaterialTokens.blurIntensity}
          blurReductionFactor={surfaceMaterialTokens.blurReductionFactor}
          tint={isDark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor }]} />
      {borderEdge && (
        <View style={[
          styles.border, borderEdge === 'top' ? styles.top : styles.bottom,
          { backgroundColor: colors[material.borderRole] },
        ]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  card: { borderRadius: surfaceShape.cornerRadius },
  topCard: { borderTopLeftRadius: surfaceShape.cornerRadius, borderTopRightRadius: surfaceShape.cornerRadius },
  border: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
