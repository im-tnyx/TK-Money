import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { resolveSurfaceChrome } from '../theme/surface-material';
import { popupTokens, typographyTokens } from '../theme/tokens';
import { MaterialSymbol, type LightMaterialSymbolName } from './material-symbol';
import { SurfaceBackground } from './surface-background';
import { useAnchoredPopup, type NativePopupAnchor } from './use-anchored-popup';

export type PopupMenuAction = {
  label: string;
  accessibilityLabel: string;
  icon: LightMaterialSymbolName;
  tone?: 'neutral' | 'destructive';
  onPress: () => void;
};

export type PopupMenuProps = {
  anchor: NativePopupAnchor | null;
  disabled: boolean;
  dismissLabel: string;
  actions: readonly PopupMenuAction[];
  onDismiss: () => void;
  /** Explicit backdrop tap; automatic placement dismissal remains silent. */
  onPressDismiss?: () => void;
};

/** Controlled screen-local menu: placement, material, clipping and accessible actions have one owner. */
export function PopupMenu({ anchor, disabled, dismissLabel, actions, onDismiss, onPressDismiss }: PopupMenuProps) {
  const { colors, fontStyle, resolvedSurfaceStyle } = useAppTheme();
  const { borderRole, backdropRole } = resolveSurfaceChrome(resolvedSurfaceStyle);
  const { overlayRef, onOverlayLayout, onCardLayout, cardStyle, ready } = useAnchoredPopup({
    anchor, maxWidth: popupTokens.maxWidth,
    gap: popupTokens.anchorGap, edge: popupTokens.edgeGap, onDismiss,
  });
  return <View ref={overlayRef} collapsable={false} onLayout={onOverlayLayout} style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={onDismiss}>
    <Pressable accessibilityRole="button" accessibilityLabel={dismissLabel} onPress={onPressDismiss ?? onDismiss}
      style={[StyleSheet.absoluteFill, { backgroundColor: colors[backdropRole] }]} />
    <View onLayout={onCardLayout} pointerEvents={ready ? 'auto' : 'none'}
      accessibilityElementsHidden={!ready} importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}
      style={[styles.menuCard, cardStyle, { borderColor: colors[borderRole] }]}>
      {ready && <SurfaceBackground variant="popup" />}
      {actions.map(action => {
        const color = action.tone === 'destructive' ? colors.destructive : colors.textPrimary;
        return <Pressable key={action.accessibilityLabel} accessibilityRole="button" accessibilityLabel={action.accessibilityLabel}
          accessibilityState={{ disabled }} disabled={disabled} onPress={action.onPress}
          style={({ pressed }) => [styles.menuAction, (pressed || disabled) && styles.muted]}>
          <MaterialSymbol name={action.icon} size={popupTokens.iconSize} color={color} />
          <Text style={[styles.menuLabel, typographyTokens.body, fontStyle('400'), { color }]}>{action.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  menuCard: { position: 'absolute', borderRadius: popupTokens.radius, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', paddingHorizontal: popupTokens.paddingHorizontal, paddingVertical: popupTokens.paddingVertical },
  menuAction: { minHeight: popupTokens.actionMinHeight, flexDirection: 'row', alignItems: 'center', gap: popupTokens.actionGap },
  menuLabel: { flexShrink: 1 },
  muted: { opacity: popupTokens.mutedOpacity },
});
