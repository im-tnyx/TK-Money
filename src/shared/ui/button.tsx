import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { surfaceShape, typographyTokens } from '../theme/tokens';
import { buttonMetrics, isButtonBlocked, resolveButtonAppearance, resolveButtonWidth, type ButtonSize, type ButtonTone, type ButtonVariant, type ButtonWidth } from './button-appearance';

export type ButtonIcon = (props: { color: string; size: number }) => ReactNode;

type ButtonContent =
  | { label: string; iconOnly?: false; icon?: ButtonIcon; iconPosition?: 'start' | 'end'; accessibilityLabel?: string; width?: ButtonWidth; loadingLabel?: string; shape?: 'rounded' | 'pill' }
  | { iconOnly: true; icon: ButtonIcon; accessibilityLabel: string; label?: never; iconPosition?: never; width?: never; loadingLabel?: never; shape?: never };

export type ButtonProps = ButtonContent & {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  onPress: () => void;
};

/** Shared action primitive. Controllers own business actions, write guards and haptic policy. */
export function Button(props: ButtonProps) {
  const { colors, isDark, fontStyle } = useAppTheme();
  const { variant = 'filled', tone = 'accent', size = 'md', disabled = false, loading = false, onPress, accessibilityHint } = props;
  const metrics = buttonMetrics[size];
  const appearance = resolveButtonAppearance(colors, isDark, variant, tone);
  const blocked = isButtonBlocked(disabled, loading);
  const circle = props.iconOnly === true;
  const width = circle ? metrics.minHeight : resolveButtonWidth(props.width ?? 'auto', size);
  const icon = props.icon ? <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {loading && circle ? <ActivityIndicator color={appearance.foreground} size="small" /> : props.icon({ color: appearance.foreground, size: metrics.iconSize })}
  </View> : null;

  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={props.accessibilityLabel ?? props.label}
    accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled: blocked, busy: loading }}
    disabled={blocked}
    onPress={() => { if (!blocked) onPress(); }}
    style={({ pressed }) => [styles.button, {
      minHeight: metrics.minHeight, minWidth: metrics.minHeight,
      width,
      alignSelf: width === '100%' ? 'stretch' : 'center',
      paddingHorizontal: circle || variant === 'ghost' ? 0 : metrics.horizontalPadding,
      paddingVertical: circle ? 0 : 8,
      borderRadius: circle || props.shape === 'pill' ? metrics.minHeight / 2 : surfaceShape.cornerRadius,
      borderWidth: appearance.outlined ? StyleSheet.hairlineWidth : 0,
      borderColor: appearance.borderColor,
      backgroundColor: appearance.backgroundColor,
    }, (pressed || blocked) && styles.muted]}>
    {props.iconPosition !== 'end' && icon}
    {!props.iconOnly && <Text style={[styles.label, typographyTokens.button, fontStyle('600'), { color: appearance.foreground }]}>
      {loading ? props.loadingLabel ?? props.label : props.label}
    </Text>}
    {props.iconPosition === 'end' && icon}
  </Pressable>;
}

const styles = StyleSheet.create({
  button: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { flexShrink: 1, textAlign: 'center' },
  muted: { opacity: 0.65 },
});
