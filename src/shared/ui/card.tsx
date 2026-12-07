import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { cardTokens } from '../theme/tokens';
import { SurfaceBackground } from './surface-background';
import { resolveSurfaceChrome } from '../theme/surface-material';

export type CardProps = PropsWithChildren<{
  layout?: keyof typeof cardTokens.layouts;
  border?: 'none' | 'outline';
}>;

/** Material container only; rows, actions, accessibility and state belong to its children. */
export function Card({ children, layout = 'rows', border = 'none' }: CardProps) {
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  const borderColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];

  return <View style={[styles.card, cardTokens.layouts[layout]]}>
    <SurfaceBackground />
    {children}
    {border === 'outline' && <View accessible={false} pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.outline, { borderColor }]} />}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: cardTokens.radius, overflow: 'hidden' },
  outline: { borderRadius: cardTokens.radius, borderWidth: StyleSheet.hairlineWidth },
});
