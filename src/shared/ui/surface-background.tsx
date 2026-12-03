import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { useBackdropTarget } from './backdrop-target';

type SurfaceBackgroundProps = {
  variant?: 'bar' | 'card' | 'sheet';
  borderEdge?: 'top' | 'bottom';
  radius?: number;
};

export function SurfaceBackground({ variant = 'card', borderEdge, radius = 12 }: SurfaceBackgroundProps) {
  const { colors, isDark, resolvedSurfaceStyle, glassEffect } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
  const { target } = useBackdropTarget();
  const contentTarget = variant === 'bar' && borderEdge ? target : null;
  // Android needs real scene content to blur. Local cards and modal sheets
  // use a translucent material instead of blurring an opaque synthetic canvas.
  const nativeBlur = glass && glassEffect === 'native'
    && (Platform.OS === 'ios' || contentTarget !== null);
  const rounded = variant !== 'bar';
  const corner = { borderRadius: glass ? radius : 12 };
  let backgroundColor: string = colors.surface;
  if (glass) {
    backgroundColor = nativeBlur ? colors.surfaceGlass : colors.surfaceGlassFallback;
    if (nativeBlur && variant === 'card') backgroundColor = colors.surfaceGlassCard;
    if (variant === 'sheet' && !nativeBlur) backgroundColor = colors.surfaceLiquidSheet;
  }

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, rounded && corner]}>
      {nativeBlur && (
        <BlurView
          blurTarget={Platform.OS === 'android' ? contentTarget ?? undefined : undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={28}
          blurReductionFactor={2}
          tint={isDark ? 'systemUltraThinMaterialDark' : 'systemUltraThinMaterialLight'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor }]} />
      {glass && rounded && (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundImage: colors.surfaceGlassSheen }]} />
          <View style={[
            StyleSheet.absoluteFill, corner, styles.rim,
            { borderColor: colors.surfaceGlassRim, borderTopColor: colors.surfaceLiquidHighlight },
          ]} />
        </>
      )}
      {borderEdge && (
        <View style={[
          styles.border, borderEdge === 'top' ? styles.top : styles.bottom,
          { backgroundColor: glass ? colors.surfaceGlassRim : colors.surfaceBorder },
        ]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  rim: { borderWidth: StyleSheet.hairlineWidth },
  border: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
