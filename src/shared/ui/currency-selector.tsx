import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { CurrencyCode } from '../currency/currency-catalog';
import { useAppTheme } from '../theme/theme-provider';
import { currencySelectorTokens, selectionRowTokens, typographyTokens } from '../theme/tokens';

export type CurrencyChoice = Readonly<{ code: CurrencyCode; symbol: string; selected: boolean; onSelect: () => void }>;

/** Controlled currency radios; the feature owns selection admission. */
export function CurrencySelector({ choices, disabled }: { choices: readonly CurrencyChoice[]; disabled: boolean }) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.choices}>
    {choices.map(({ code, symbol, selected, onSelect }) =>
      <Pressable key={code} accessibilityRole="radio" accessibilityLabel={code + ' currency'}
        accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onSelect}
        style={({ pressed }) => [styles.choice, (pressed || disabled) && styles.muted]}>
        <View style={[styles.icon, { borderColor: selected ? colors.accent : colors.surfaceBorder,
          borderWidth: selected ? currencySelectorTokens.selectedBorderWidth : currencySelectorTokens.borderWidth }]}>
          <Text accessible={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
            style={[typographyTokens.body, fontStyle(selected ? '600' : '400'), { color: selected ? colors.accent : colors.textPrimary }]}>{symbol}</Text>
        </View>
        <Text style={[typographyTokens.caption, fontStyle(selected ? '600' : '400'), { color: selected ? colors.accent : colors.textSecondary }]}>{code}</Text>
      </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  choices: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: currencySelectorTokens.gap },
  choice: { minWidth: currencySelectorTokens.touchSize, minHeight: currencySelectorTokens.touchSize,
    alignItems: 'center', justifyContent: 'center', gap: currencySelectorTokens.labelGap },
  icon: { width: currencySelectorTokens.iconSize, height: currencySelectorTokens.iconSize,
    borderRadius: currencySelectorTokens.radius, alignItems: 'center', justifyContent: 'center' },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
