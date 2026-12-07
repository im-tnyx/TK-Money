import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { accountFormTokens, selectionBorder } from '../theme/tokens';
import { SurfaceBackground } from './surface-background';

/** Decorative mode surface. The surrounding control retains its own touch
 * target, accessibility role, focus and callbacks. */
export function SelectionModeSurface({ shape, selected, children }: PropsWithChildren<{
  shape: 'circle' | 'pill';
  selected: boolean;
}>) {
  const { colors } = useAppTheme();
  return <View pointerEvents="none" style={[styles.modeOutline, shape === 'circle' ? styles.dateModeCircle : styles.modePill,
    { borderColor: selected ? colors.accent : colors.surfaceBorder,
      borderWidth: selected ? selectionBorder.selected : selectionBorder.unselected }]}>
    <SurfaceBackground variant="card" />
    {children}
  </View>;
}

const styles = StyleSheet.create({
  modeOutline: { minHeight: accountFormTokens.date.modeVisualSize, borderRadius: accountFormTokens.date.modeRadius, justifyContent: 'center', overflow: 'hidden' },
  dateModeCircle: { width: accountFormTokens.date.modeVisualSize, height: accountFormTokens.date.modeVisualSize, alignItems: 'center' },
  modePill: { alignSelf: 'stretch', minWidth: 0 },
});
