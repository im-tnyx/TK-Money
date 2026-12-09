import type { PropsWithChildren } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { cardTokens, layout, transactionHistoryTokens } from '../theme/tokens';
import { resolveSurfaceChrome } from '../theme/surface-material';
import { SurfaceBackground } from './surface-background';

/** Keep the same text insets in both states; only docking reveals the
 * inset Liquid/Solid surface with square top corners and rounded bottom corners.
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

// Dock flush with the toolbar; the lower edge retains the shared card shape.
const dockedCorners = {
  borderTopLeftRadius: 0,
  borderTopRightRadius: 0,
  borderBottomLeftRadius: cardTokens.radius,
  borderBottomRightRadius: cardTokens.radius,
} as const;

const styles = StyleSheet.create({
  surface: { alignSelf: 'stretch', marginHorizontal: layout.screenHorizontalPadding, flexShrink: 0, minHeight: transactionHistoryTokens.summary.minHeight, justifyContent: 'center', zIndex: 1 },
  docked: { ...dockedCorners, overflow: 'hidden' },
  outline: { ...dockedCorners, borderWidth: StyleSheet.hairlineWidth },
});
