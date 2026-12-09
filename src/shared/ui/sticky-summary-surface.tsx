import type { PropsWithChildren } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { transactionHistoryTokens } from '../theme/tokens';
import { SurfaceBackground } from './surface-background';

/** Intrinsic, cardless content in the same scroll scene. Only the docked
 * surface uses the shared overlay material; ordinary totals use the canvas.
 */
export function StickySummarySurface({ docked, translateY, children }: PropsWithChildren<{
  docked: boolean;
  translateY: number | Animated.AnimatedInterpolation<number>;
}>) {
  const { colors } = useAppTheme();
  return <Animated.View collapsable={false} style={[styles.surface,
    !docked && { backgroundColor: colors.canvas }, { transform: [{ translateY }] }]}>
    {docked && <SurfaceBackground variant="sticky" />}
    {children}
  </Animated.View>;
}

const styles = StyleSheet.create({
  surface: { alignSelf: 'stretch', flexShrink: 0, minHeight: transactionHistoryTokens.summary.minHeight, justifyContent: 'center', zIndex: 1 },
});
