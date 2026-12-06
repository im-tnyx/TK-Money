import type { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/theme-provider';
import { swipeAction, topBar, typographyTokens } from '../theme/tokens';
import type { SwipeRelease } from './swipe-reveal';
import { useSwipeReveal } from './use-swipe-reveal';

type SwipeDeleteRowProps = PropsWithChildren<{
  open: boolean;
  disabled: boolean;
  onRevealStart: () => boolean;
  onActionThreshold: () => void;
  onRevealEnd: (result: SwipeRelease) => boolean;
  onRowTouchStart: (event: GestureResponderEvent) => void;
  deleteLabel: string;
  onDelete: () => void;
}>;

/** Presentation-only action reveal. Children include the entire moving card. */
export function SwipeDeleteRow({ children, open, disabled, onRevealStart, onActionThreshold, onRevealEnd, onRowTouchStart, deleteLabel, onDelete }: SwipeDeleteRowProps) {
  const { colors, fontStyle } = useAppTheme();
  const { onLayout, panHandlers, translation, revealWidth, actionAnchorWidth, actionPillWidth, actionScale, actionOpacity } = useSwipeReveal({ open, disabled, onRevealStart, onActionThreshold, onRevealEnd });
  const actionAvailable = open && !disabled;
  return <View style={styles.clip} onLayout={onLayout} onTouchStart={onRowTouchStart}>
    {/* Real layout clipping follows the exposed card edge; the action is anchored to the row inset. */}
    <Animated.View collapsable={false} pointerEvents={actionAvailable ? 'auto' : 'none'} accessibilityElementsHidden={!actionAvailable}
      importantForAccessibility={actionAvailable ? 'auto' : 'no-hide-descendants'}
      style={[styles.revealMask, { width: revealWidth }]}>
      <Animated.View collapsable={false} style={[styles.actionAnchor, { width: actionAnchorWidth }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={deleteLabel} disabled={!actionAvailable}
          accessibilityState={{ disabled: !actionAvailable }} onPress={onDelete}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Animated.View style={[styles.actionContent, { width: actionPillWidth, opacity: actionOpacity, transform: [{ scale: actionScale }] }]}>
            <View style={[styles.pill, { backgroundColor: colors.destructive }]}>
              <Svg accessible={false} width={topBar.backIconSize} height={topBar.backIconSize} viewBox="0 0 20 20">
                <Path d="M3 5 H17 M8 5 V2 H12 V5 M5 5 L6 18 H14 L15 5 M8.5 8 V15 M11.5 8 V15"
                  fill="none" stroke={colors.onDestructive} strokeWidth={2} strokeLinecap="square" />
              </Svg>
            </View>
            <Text accessible={false} maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}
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
  revealMask: { position: 'absolute', top: 0, bottom: 0, end: 0, overflow: 'hidden' },
  actionAnchor: { position: 'absolute', top: 0, bottom: 0, end: 0 },
  button: { flex: 1, alignItems: 'flex-end', justifyContent: 'center' },
  actionContent: { alignItems: 'center', gap: swipeAction.labelGap },
  actionLabel: { width: swipeAction.circleSize, lineHeight: swipeAction.labelLineHeight, includeFontPadding: false, textAlign: 'center' },
  pill: { width: '100%', height: swipeAction.circleSize, borderRadius: swipeAction.circleSize / 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
});
