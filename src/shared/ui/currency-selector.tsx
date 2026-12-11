import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CurrencyCode } from '../currency/currency-catalog';
import { useAppTheme } from '../theme/theme-provider';
import { currencySelectorTokens, selectionRowTokens, typographyTokens } from '../theme/tokens';
import { MaterialSymbol } from './material-symbol';

export type CurrencyChoice = Readonly<{ code: CurrencyCode; symbol: string; selected: boolean; onSelect: () => void }>;

/** Controlled trailing currency radios; scroll excess choices without wrapping the amount row. */
export function CurrencySelector({ choices, disabled, onAddCurrency }: { choices: readonly CurrencyChoice[]; disabled: boolean; onAddCurrency?: () => void }) {
  const { colors, fontStyle } = useAppTheme();
  if (choices.length === 0) return null;
  const itemCount = choices.length + (onAddCurrency ? 1 : 0);
  const preferredWidth = itemCount * currencySelectorTokens.touchSize +
    (itemCount - 1) * currencySelectorTokens.gap;
  return <ScrollView horizontal keyboardShouldPersistTaps="handled" nestedScrollEnabled
    style={[styles.viewport, { width: preferredWidth }]} contentContainerStyle={styles.choices}>
    {choices.map(({ code, symbol, selected, onSelect }) =>
      <Pressable key={code} accessibilityRole="radio" accessibilityLabel={code + ' currency'}
        accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onSelect}
        style={({ pressed }) => [styles.choice, (pressed || disabled) && styles.muted]}>
        <View style={[styles.icon, { borderColor: selected ? colors.accent : colors.surfaceBorder,
          borderWidth: selected ? currencySelectorTokens.selectedBorderWidth : currencySelectorTokens.borderWidth }]}>
          <Text accessible={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
            style={[typographyTokens.currencyChoiceSymbol, fontStyle(selected ? '600' : '400'), { color: selected ? colors.accent : colors.textPrimary }]}>{symbol}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.code, typographyTokens.caption, fontStyle(selected ? '600' : '400'), { color: selected ? colors.accent : colors.textSecondary }]}>{code}</Text>
      </Pressable>)}
    {onAddCurrency && <Pressable accessibilityRole="button" accessibilityLabel="Add Sub Currency"
      accessibilityState={{ disabled }} disabled={disabled} onPress={onAddCurrency}
      style={({ pressed }) => [styles.choice, (pressed || disabled) && styles.muted]}>
      <View style={[styles.icon, { borderColor: colors.surfaceBorder, borderWidth: currencySelectorTokens.borderWidth }]}>
        <MaterialSymbol name="add" size={typographyTokens.currencyChoiceSymbol.fontSize} color={colors.textPrimary} />
      </View>
      <Text accessible={false} numberOfLines={1} style={[styles.code, typographyTokens.caption, fontStyle('400')]}>{' '}</Text>
    </Pressable>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  viewport: { flexGrow: 0, flexShrink: 1, minWidth: currencySelectorTokens.touchSize },
  choices: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: currencySelectorTokens.gap },
  choice: { minWidth: currencySelectorTokens.touchSize, minHeight: currencySelectorTokens.touchSize,
    alignItems: 'center', justifyContent: 'center', gap: currencySelectorTokens.labelGap },
  icon: { width: currencySelectorTokens.iconSize, height: currencySelectorTokens.iconSize,
    borderRadius: currencySelectorTokens.radius, alignItems: 'center', justifyContent: 'center' },
  code: { includeFontPadding: false },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
