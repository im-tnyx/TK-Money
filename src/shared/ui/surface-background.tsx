import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View } from 'react-native';

import { surfaceShape } from '../theme/tokens';
import { useAppTheme } from '../theme/theme-provider';
import { useBackdropTarget } from './backdrop-target';

type SurfaceBackgroundProps = {
  variant?: 'bar' | 'card' | 'sheet' | 'toolbar' | 'popup';
  borderEdge?: 'top' | 'bottom';
};

export function SurfaceBackground({ variant = 'card', borderEdge }: SurfaceBackgroundProps) {
  const { colors, isDark, resolvedSurfaceStyle, glassEffect } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
  const { target } = useBackdropTarget();
  const contentTarget = (variant === 'bar' && borderEdge) || variant === 'popup' ? target : null;
  // Android bars and screen-local popups can sample the focused real scene.
  // Other local cards and modal sheets use translucent material without a target.
  const nativeBlur = glass && variant !== 'toolbar' && glassEffect === 'native'
    && (Platform.OS === 'ios' || contentTarget !== null);
  const card = variant === 'card';
  let backgroundColor: string = colors.surface;
  if (glass) {
    backgroundColor = nativeBlur ? colors.surfaceGlass : colors.surfaceGlassFallback;
    if (nativeBlur && variant === 'card') backgroundColor = colors.surfaceGlassCard;
    // Toolbar actions sit over the bar's already-resolved material, not a second blur.
    if (variant === 'toolbar') backgroundColor = colors.surfaceGlassCard;
    // Floating menus overlap editable text: keep their themed tint consistent with or without native blur.
    // The ordinary card and sheet material policies stay unchanged.
    if (variant === 'popup' || (variant === 'sheet' && !nativeBlur)) backgroundColor = colors.surfaceLiquidSheet;
  }

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, card && styles.card]}>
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
      {borderEdge && (
        <View style={[
          styles.border, borderEdge === 'top' ? styles.top : styles.bottom,
          { backgroundColor: glass ? colors.surfaceLiquidBorder : colors.surfaceBorder },
        ]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  card: { borderRadius: surfaceShape.cornerRadius },
  border: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
