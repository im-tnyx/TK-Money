import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DisclosureIndicator } from './disclosure-indicator';
import { useAppTheme } from '../theme/theme-provider';
import { accountListTokens, layout, selectionRowTokens, settingsRow, transactionHistoryTokens, typographyTokens } from '../theme/tokens';

export type SelectionRowProps = {
  label: string;
  tone?: 'neutral' | 'destructive';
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
  density?: 'default' | 'history' | 'account-list';
  feedback?: 'dimmed' | 'subtle';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'switch' | 'checkbox';
  checked?: boolean;
  onDelete?: () => void;
  deleteLabel?: string;
};

/** Presentational row. Controllers own navigation, selection, mutation and haptics.
 * Use a decorative ToggleIndicator for a switch row, or a passive row for an independently interactive shared Toggle.
 */
export function SelectionRow({
  label, tone = 'neutral', subtitle, value, leading, symbol, valueLeading, trailing, onPress,
  disabled = false, expanded, dropdown = false, showChevron = true, separator = false,
  financialLabel = false, compact = false, density = 'default', feedback = 'dimmed', accessibilityLabel,
  accessibilityHint, accessibilityRole = 'button', checked, onDelete, deleteLabel,
}: SelectionRowProps) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const history = density === 'history';
  const accountList = density === 'account-list';
  const content = <>
    {leading}
    {symbol !== undefined && <Text style={[styles.symbol, fontStyle('600'), { color: colors.textPrimary }]}>{symbol}</Text>}
    <View style={[styles.labelGroup, (compact || history) && styles.compactLabelGroup]}>
      <Text numberOfLines={accountList ? 1 : undefined} ellipsizeMode={accountList ? 'tail' : undefined} style={[styles.label, financialLabel ? typographyTokens.body : undefined, financialLabel ? financialFontStyle('400') : fontStyle('600'), { color: tone === 'destructive' ? colors.destructive : colors.textPrimary }]}>{label}</Text>
      {subtitle && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{subtitle}</Text>}
    </View>
    {valueLeading}
    {value !== undefined && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{value}</Text>}
    {trailing}
    {onPress && showChevron && <DisclosureIndicator expanded={dropdown && expanded === true} compact />}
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
      style={({ pressed }) => [styles.row, compact && styles.compactRow, history && styles.historyRow, accountList && styles.accountListRow,
        feedback === 'subtle' ? pressed && styles.pressed : (pressed || disabled) && styles.dim]}>{content}</Pressable>
      : <View style={[styles.row, compact && styles.compactRow, history && styles.historyRow, accountList && styles.accountListRow]}>{content}</View>}
  </>;
}

const styles = StyleSheet.create({
  row: { minHeight: settingsRow.minHeight, paddingVertical: settingsRow.paddingVertical, paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap },
  compactRow: { paddingVertical: settingsRow.compactPaddingVertical },
  historyRow: { ...transactionHistoryTokens.row },
  accountListRow: { ...accountListTokens.row },
  labelGroup: { flex: 1, minWidth: 0, gap: settingsRow.labelGap },
  compactLabelGroup: { gap: settingsRow.compactLabelGap },
  label: { ...typographyTokens.bodyEmphasis },
  value: { flexShrink: 1, ...typographyTokens.secondary },
  symbol: { ...typographyTokens.currencySymbol, minWidth: selectionRowTokens.symbolWidth, textAlign: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: layout.cardHorizontalPadding },
  dim: { opacity: selectionRowTokens.dimOpacity },
  pressed: { opacity: selectionRowTokens.pressedOpacity },
});
