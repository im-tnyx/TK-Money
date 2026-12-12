import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { buttonTokens, typographyTokens } from '../theme/tokens';
import { isButtonBlocked, resolveButtonAppearance, resolveButtonWidth, resolveToolbarButtonAppearance, shouldMuteButton, type ButtonSize, type ButtonTone, type ButtonVariant, type ButtonWidth } from './button-appearance';
import { SurfaceBackground } from './surface-background';

export type ButtonIcon = (props: { color: string; size: number }) => ReactNode;

type ButtonContent =
  | { label: string; iconOnly?: false; icon?: ButtonIcon; iconPosition?: 'start' | 'end'; accessibilityLabel?: string; width?: ButtonWidth; loadingLabel?: string }
  | { iconOnly: true; icon: ButtonIcon; accessibilityLabel: string; label?: never; iconPosition?: never; width?: never; loadingLabel?: never };

type ButtonPresentation =
  | { presentation?: 'standard'; variant?: ButtonVariant; size?: ButtonSize; keepDisabledVisible?: never }
  | { presentation: 'toolbar'; variant?: 'outline'; size?: never; width?: never; keepDisabledVisible?: boolean };

export type ButtonProps = ButtonContent & ButtonPresentation & {
  tone?: ButtonTone;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  onPress: () => void;
  onPressIn?: () => void;
};

/** One action primitive: visual geometry is independent of the pressable slot.
 * Callers own business actions and haptic policy.
 */
export function Button(props: ButtonProps) {
  const { colors, isDark, fontStyle, resolvedSurfaceStyle } = useAppTheme();
  const { variant = 'filled', tone = 'accent', size = 'md', disabled = false, loading = false, onPress, accessibilityHint } = props;
  const toolbar = props.presentation === 'toolbar';
  const metrics = buttonTokens.sizes[size];
  const blocked = isButtonBlocked(disabled, loading);
  const visibleDisabled = toolbar && props.keepDisabledVisible === true && disabled && !loading;
  const appearance = toolbar
    ? resolveToolbarButtonAppearance(colors, tone, visibleDisabled, resolvedSurfaceStyle === 'glass')
    : resolveButtonAppearance(colors, isDark, variant, tone);
  const circle = props.iconOnly === true;
  const width = circle ? metrics.touchHeight : resolveButtonWidth(props.width ?? 'auto', size);
  const icon = props.icon ? <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {loading && circle ? <ActivityIndicator color={appearance.foreground} size="small" /> : props.icon({ color: appearance.foreground, size: toolbar ? buttonTokens.toolbar.iconSize : metrics.iconSize })}
  </View> : null;
  const content = <>
    {props.iconPosition !== 'end' && icon}
    {!props.iconOnly && <Text numberOfLines={toolbar ? 1 : undefined} adjustsFontSizeToFit={toolbar ? true : undefined}
      minimumFontScale={toolbar ? buttonTokens.toolbar.minimumFontScale : undefined}
      style={[toolbar ? styles.toolbarLabel : styles.label, toolbar && props.icon && styles.toolbarLabelWithIcon, typographyTokens.button, size === 'xs' && typographyTokens.secondary, fontStyle('600'), { color: appearance.foreground }]}>
      {loading ? props.loadingLabel ?? props.label : props.label}
    </Text>}
    {props.iconPosition === 'end' && icon}
  </>;

  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={props.accessibilityLabel ?? props.label}
    accessibilityHint={accessibilityHint}
    accessibilityState={{ disabled: blocked, busy: loading }}
    disabled={blocked}
    onPressIn={() => { if (!blocked) props.onPressIn?.(); }}
    onPress={() => { if (!blocked) onPress(); }}
    style={({ pressed }) => [
      toolbar ? styles.toolbarSlot : [styles.standardSlot, {
        minHeight: metrics.touchHeight, minWidth: metrics.touchHeight,
        width, alignSelf: width === '100%' ? 'stretch' : 'center',
      }],
      toolbar && !circle && styles.toolbarTextSlot,
      shouldMuteButton(pressed, blocked, visibleDisabled) && styles.muted,
    ]}>
    {toolbar ? <View style={[styles.toolbarVisual, styles.pill, circle ? styles.toolbarCircle : styles.toolbarTextVisual, { borderColor: appearance.borderColor }]}>
      <SurfaceBackground variant="toolbar" />
      {content}
    </View> : <View style={[styles.visual, styles.pill, {
      minHeight: metrics.visualHeight,
      gap: size === 'xs' ? buttonTokens.compactContentGap : buttonTokens.contentGap,
      paddingHorizontal: circle || variant === 'ghost' ? 0 : metrics.horizontalPadding,
      paddingStart: size === 'xs' && !circle && variant !== 'ghost' && props.icon && props.iconPosition !== 'end'
        ? buttonTokens.compactLeadingPadding : undefined,
      paddingVertical: circle ? 0 : size === 'xs' ? buttonTokens.compactVerticalPadding : buttonTokens.verticalPadding,
      borderWidth: appearance.outlined ? StyleSheet.hairlineWidth : 0,
      borderColor: appearance.borderColor,
      backgroundColor: appearance.backgroundColor,
    }, circle && { width: metrics.visualHeight, height: metrics.visualHeight, alignSelf: 'center' }]}>
      {content}
    </View>}
  </Pressable>;
}

const styles = StyleSheet.create({
  standardSlot: { maxWidth: '100%', alignItems: 'stretch', justifyContent: 'center' },
  visual: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: buttonTokens.radius },
  label: { flexShrink: 1, textAlign: 'center' },
  toolbarSlot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  toolbarTextSlot: { alignItems: 'flex-end', paddingEnd: buttonTokens.toolbar.endPadding },
  toolbarVisual: {
    height: buttonTokens.toolbar.visualSize, borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
  },
  toolbarCircle: { width: buttonTokens.toolbar.visualSize },
  toolbarTextVisual: { width: '100%', paddingHorizontal: buttonTokens.toolbar.textHorizontalPadding },
  toolbarLabel: { maxWidth: '100%', textAlign: 'center' },
  toolbarLabelWithIcon: { flexShrink: 1 },
  muted: { opacity: buttonTokens.mutedOpacity },
});
