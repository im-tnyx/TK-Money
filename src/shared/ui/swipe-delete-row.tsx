import type { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/theme-provider';
import { swipeAction, topBar } from '../theme/tokens';
import { SWIPE_REVEAL } from './swipe-reveal';
import { useSwipeReveal } from './use-swipe-reveal';

type SwipeDeleteRowProps = PropsWithChildren<{
  open: boolean;
  disabled: boolean;
  onRevealStart: () => boolean;
  onRevealEnd: (reveal: boolean) => boolean;
  deleteLabel: string;
  onDelete: () => void;
}>;

/** Presentation-only action reveal. The caller owns confirmation and persistence. */
export function SwipeDeleteRow({ children, open, disabled, onRevealStart, onRevealEnd, deleteLabel, onDelete }: SwipeDeleteRowProps) {
  const { colors } = useAppTheme();
  const { panHandlers, translation, actionTranslation } = useSwipeReveal({ open, disabled, onRevealStart, onRevealEnd });
  const actionAvailable = open && !disabled;
  return <View style={styles.clip}>
    <Animated.View {...panHandlers} style={{ transform: [{ translateX: translation }] }}>
      {children}
    </Animated.View>
    <Animated.View pointerEvents={actionAvailable ? 'auto' : 'none'} accessibilityElementsHidden={!actionAvailable}
      importantForAccessibility={actionAvailable ? 'auto' : 'no-hide-descendants'}
      style={[styles.action, { transform: [{ translateX: actionTranslation }] }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={deleteLabel} disabled={!actionAvailable}
        accessibilityState={{ disabled: !actionAvailable }} onPress={onDelete}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <View style={[styles.circle, { backgroundColor: colors.destructive }]}>
          <Svg accessible={false} width={topBar.backIconSize} height={topBar.backIconSize} viewBox="0 0 20 20">
            <Path d="M3 5 H17 M8 5 V2 H12 V5 M5 5 L6 18 H14 L15 5 M8.5 8 V15 M11.5 8 V15"
              fill="none" stroke={colors.onDestructive} strokeWidth={2} strokeLinecap="square" />
          </Svg>
        </View>
      </Pressable>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  action: { position: 'absolute', top: 0, bottom: 0, end: 0, width: SWIPE_REVEAL.actionWidth },
  button: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  circle: { width: swipeAction.circleSize, height: swipeAction.circleSize, borderRadius: swipeAction.circleSize / 2, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.65 },
});
