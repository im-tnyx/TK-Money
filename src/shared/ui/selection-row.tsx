import type { ReactNode } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { layout, selectionRowTokens, settingsRow, typographyTokens } from '../theme/tokens';

export type SelectionRowProps = {
  label: string;
  subtitle?: string;
  value?: string;
  leading?: ReactNode;
  symbol?: string;
  valueLeading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  expanded?: boolean;
  dropdown?: boolean;
  showChevron?: boolean;
  separator?: boolean;
  financialLabel?: boolean;
  compact?: boolean;
  feedback?: 'dimmed' | 'subtle';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'switch';
  checked?: boolean;
  onDelete?: () => void;
  deleteLabel?: string;
};

/** Presentational row. Controllers own navigation, selection, mutation and haptics.
 * Use a passive row for an independently interactive trailing child, such as a native Switch.
 */
export function SelectionRow({
  label, subtitle, value, leading, symbol, valueLeading, trailing, onPress,
  disabled = false, expanded, dropdown = false, showChevron = true, separator = false,
  financialLabel = false, compact = false, feedback = 'dimmed', accessibilityLabel,
  accessibilityHint, accessibilityRole = 'button', checked, onDelete, deleteLabel,
}: SelectionRowProps) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const content = <>
    {leading}
    {symbol !== undefined && <Text style={[styles.symbol, fontStyle('600'), { color: colors.textPrimary }]}>{symbol}</Text>}
    <View style={[styles.labelGroup, compact && styles.compactLabelGroup]}>
      <Text style={[styles.label, financialLabel ? typographyTokens.body : undefined, financialLabel ? financialFontStyle('400') : fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
      {subtitle && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{subtitle}</Text>}
    </View>
    {valueLeading}
    {value !== undefined && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{value}</Text>}
    {trailing}
    {onPress && showChevron && <View accessible={false} style={[styles.chevron, { borderColor: colors.textSecondary,
      transform: [{ rotate: dropdown && expanded ? '135deg' : I18nManager.isRTL ? '225deg' : '45deg' }] }]} />}
  </>;

  return <>
    {separator && <View accessible={false} style={[styles.separator, { backgroundColor: resolvedSurfaceStyle === 'glass' ? colors.surfaceLiquidBorder : colors.surfaceBorder }]} />}
    {onPress ? <Pressable accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? [label, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      accessibilityValue={value === undefined ? undefined : { text: value }}
      accessibilityActions={onDelete && !disabled ? [{ name: 'delete', label: deleteLabel }] : undefined}
      onAccessibilityAction={onDelete && !disabled ? (event) => { if (event.nativeEvent.actionName === 'delete') onDelete(); } : undefined}
      accessibilityState={{ disabled, expanded, checked }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.row, compact && styles.compactRow,
        feedback === 'subtle' ? pressed && styles.pressed : (pressed || disabled) && styles.dim]}>{content}</Pressable>
      : <View style={[styles.row, compact && styles.compactRow]}>{content}</View>}
  </>;
}

const styles = StyleSheet.create({
  row: { minHeight: settingsRow.minHeight, paddingVertical: settingsRow.paddingVertical, paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap },
  compactRow: { paddingVertical: settingsRow.compactPaddingVertical },
  labelGroup: { flex: 1, gap: settingsRow.labelGap },
  compactLabelGroup: { gap: settingsRow.compactLabelGap },
  label: { ...typographyTokens.bodyEmphasis },
  value: { flexShrink: 1, ...typographyTokens.secondary },
  symbol: { ...typographyTokens.financialAmount, minWidth: selectionRowTokens.symbolWidth, textAlign: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: layout.cardHorizontalPadding },
  chevron: { width: selectionRowTokens.chevronSize, height: selectionRowTokens.chevronSize, borderTopWidth: selectionRowTokens.chevronStroke, borderRightWidth: selectionRowTokens.chevronStroke },
  dim: { opacity: selectionRowTokens.dimOpacity },
  pressed: { opacity: selectionRowTokens.pressedOpacity },
});
