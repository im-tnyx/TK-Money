import type { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/theme-provider';
import { swipeAction, topBar, typographyTokens } from '../theme/tokens';
import { SWIPE_REVEAL } from './swipe-reveal';
import { useSwipeReveal } from './use-swipe-reveal';

type SwipeDeleteRowProps = PropsWithChildren<{
  open: boolean;
  disabled: boolean;
  onRevealStart: () => boolean;
  onRevealEnd: (reveal: boolean) => boolean;
  onRowTouchStart: (event: GestureResponderEvent) => void;
  deleteLabel: string;
  onDelete: () => void;
}>;

/** Presentation-only action reveal. Children include the entire moving card. */
export function SwipeDeleteRow({ children, open, disabled, onRevealStart, onRevealEnd, onRowTouchStart, deleteLabel, onDelete }: SwipeDeleteRowProps) {
  const { colors, fontStyle } = useAppTheme();
  const { panHandlers, translation, revealMaskTranslation, actionAnchorTranslation, actionScale, actionOpacity } = useSwipeReveal({ open, disabled, onRevealStart, onRevealEnd });
  const actionAvailable = open && !disabled;
  return <View style={styles.clip} onTouchStart={onRowTouchStart}>
    {/* Stationary trailing action beneath the card, exposed by a moving clip. */}
    <Animated.View collapsable={false} pointerEvents={actionAvailable ? 'auto' : 'none'} accessibilityElementsHidden={!actionAvailable}
      importantForAccessibility={actionAvailable ? 'auto' : 'no-hide-descendants'}
      style={[styles.revealMask, { transform: [{ translateX: revealMaskTranslation }] }]}>
      <Animated.View style={[styles.actionAnchor, { transform: [{ translateX: actionAnchorTranslation }] }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={deleteLabel} disabled={!actionAvailable}
          accessibilityState={{ disabled: !actionAvailable }} onPress={onDelete}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Animated.View style={[styles.actionContent, { opacity: actionOpacity, transform: [{ scale: actionScale }] }]}>
            <View style={[styles.circle, { backgroundColor: colors.destructive }]}>
              <Svg accessible={false} width={topBar.backIconSize} height={topBar.backIconSize} viewBox="0 0 20 20">
                <Path d="M3 5 H17 M8 5 V2 H12 V5 M5 5 L6 18 H14 L15 5 M8.5 8 V15 M11.5 8 V15"
                  fill="none" stroke={colors.onDestructive} strokeWidth={2} strokeLinecap="square" />
              </Svg>
            </View>
            <Text accessible={false} maxFontSizeMultiplier={1.2}
              style={[typographyTokens.caption, fontStyle('400'), styles.actionLabel, { color: colors.textSecondary }]}>Delete</Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Animated.View>
    <Animated.View {...panHandlers} style={{ transform: [{ translateX: translation }] }}>
      {children}
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  revealMask: { position: 'absolute', top: 0, bottom: 0, end: 0, width: SWIPE_REVEAL.actionWidth, overflow: 'hidden' },
  actionAnchor: { flex: 1 },
  button: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  actionContent: { alignItems: 'center', gap: swipeAction.labelGap },
  actionLabel: { lineHeight: swipeAction.labelLineHeight, includeFontPadding: false, textAlign: 'center' },
  circle: { width: swipeAction.circleSize, height: swipeAction.circleSize, borderRadius: swipeAction.circleSize / 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
});
