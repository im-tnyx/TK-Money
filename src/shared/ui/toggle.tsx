import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { toggleTokens } from '../theme/tokens';
import { resolveToggleThumbOffset } from './toggle-layout';
import { MaterialSymbol } from './material-symbol';

/** Decorative track for an already accessible, interactive parent such as SelectionRow. */
export function ToggleIndicator({ value }: { value: boolean }) {
  const { colors } = useAppTheme();
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.track, { backgroundColor: value ? colors.accent : colors.surfaceBorder }]}>
    <View style={[styles.thumb, { backgroundColor: value ? colors.toggleThumbOn : colors.toggleThumbOff,
      transform: [{ translateX: resolveToggleThumbOffset(value, I18nManager.isRTL) }] }]}>
      {value && <MaterialSymbol name="check" weight={300} size={toggleTokens.checkSize} color={colors.accent} />}
    </View>
  </View>;
}

type ToggleProps = {
  value: boolean;
  disabled?: boolean;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onValueChange?: (value: boolean) => void;
};

/** Controlled standalone switch. No storage, native Switch, local value or haptic side effects. */
export function Toggle({ value, disabled = false, accessibilityLabel, accessibilityHint, onValueChange }: ToggleProps) {
  const blocked = disabled || !onValueChange;
  return <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} accessibilityHint={accessibilityHint}
    accessibilityState={{ checked: value, disabled: blocked }} disabled={blocked}
    onPress={() => { if (!blocked) onValueChange?.(!value); }}
    style={({ pressed }) => [styles.touch, pressed && !blocked && styles.pressed]}>
    <ToggleIndicator value={value} />
  </Pressable>;
}

const styles = StyleSheet.create({
  track: { width: toggleTokens.trackWidth, height: toggleTokens.trackHeight, borderRadius: toggleTokens.trackRadius,
    padding: toggleTokens.inset, flexShrink: 0 },
  thumb: { width: toggleTokens.thumbSize, height: toggleTokens.thumbSize, borderRadius: toggleTokens.thumbRadius,
    alignItems: 'center', justifyContent: 'center' },
  touch: { minWidth: toggleTokens.touchSize, minHeight: toggleTokens.touchSize, flexShrink: 0,
    alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: toggleTokens.pressedOpacity },
});
