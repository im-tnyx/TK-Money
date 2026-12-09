import type { PropsWithChildren } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { cardTokens, layout, transactionHistoryTokens } from '../theme/tokens';
import { resolveSurfaceChrome } from '../theme/surface-material';
import { SurfaceBackground } from './surface-background';

/** Keep the same text insets in both states; only docking reveals the
 * rounded, inset Liquid/Solid surface and its non-interactive outline.
 */
export function StickySummarySurface({ docked, translateY, children }: PropsWithChildren<{
  docked: boolean;
  translateY: number | Animated.AnimatedInterpolation<number>;
}>) {
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  const borderColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  return <Animated.View collapsable={false} style={[styles.surface,
    docked ? styles.docked : { backgroundColor: colors.canvas }, { transform: [{ translateY }] }]}>
    {docked && <SurfaceBackground variant="sticky" />}
    {children}
    {docked && <View accessible={false} pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.outline, { borderColor }]} />}
  </Animated.View>;
}

const styles = StyleSheet.create({
  surface: { alignSelf: 'stretch', marginHorizontal: layout.screenHorizontalPadding, flexShrink: 0, minHeight: transactionHistoryTokens.summary.minHeight, justifyContent: 'center', zIndex: 1 },
  docked: { borderRadius: cardTokens.radius, overflow: 'hidden' },
  outline: { borderRadius: cardTokens.radius, borderWidth: StyleSheet.hairlineWidth },
});
