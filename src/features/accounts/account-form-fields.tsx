import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { inputTokens, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';

/** Feature-local reference geometry; opt in per form without changing the standard fields. */
export const accountReferenceField = { iconSize: 24, columnGap: 16, labelInset: 40, amountSize: inputTokens.displayAmount.fontSize, daySize: 26 } as const;

type TextFieldProps = { label: string; value: string; disabled: boolean; onChange: (value: string) => void; referenceLayout?: boolean };
type CurrencyChoice = { code: CurrencyCode; symbol: string; selected: boolean; onSelect: () => void };
type MoneyFieldProps = TextFieldProps & {
  currencySymbol: string;
  currencyCode: CurrencyCode;
  moneyInputKey: string;
  currencyChoices?: readonly CurrencyChoice[];
};

export function AccountNameField({ label, value, disabled, onChange, referenceLayout = false }: TextFieldProps) {
  const { colors } = useAppTheme();
  const input = <InputField accessibilityLabel={label} disabled={disabled}
    value={value} onChangeText={onChange} placeholder={label}
    textRole={referenceLayout ? 'display-name' : 'body'} grow={referenceLayout} />;
  if (!referenceLayout) return input;
  return <View style={styles.referenceRow}>
    <View accessible={false} style={styles.referenceIcon}>
      <Svg accessible={false} width={accountReferenceField.iconSize} height={accountReferenceField.iconSize} viewBox="0 0 24 24">
        <Path d="M5 16 L12 3 L19 16 M8 11 H16 M3 21 H21" fill="none" stroke={colors.textPrimary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </View>
    {input}
  </View>;
}

export function AccountMoneyField({ label, value, disabled, onChange, currencySymbol, currencyCode, moneyInputKey, currencyChoices = [], referenceLayout = false }: MoneyFieldProps) {
  const { colors, fontStyle } = useAppTheme();
  const choices = currencyChoices.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
    style={referenceLayout ? styles.referenceCurrencyScroll : styles.currencyScroll} contentContainerStyle={styles.currencyChoices}>
    {currencyChoices.map(({ code, symbol, selected, onSelect }) =>
      <Pressable key={code} accessibilityRole="radio" accessibilityLabel={code + ' currency'} accessibilityState={{ checked: selected, disabled }}
        disabled={disabled} onPress={onSelect} style={[styles.currencyChoice, { borderColor: selected ? colors.accent : colors.surfaceBorder }]}>
        <Text style={[typographyTokens.secondary, fontStyle('400'), { color: selected ? colors.accent : colors.textPrimary }]}>{symbol}</Text>
      </Pressable>)}
  </ScrollView>;
  const symbol = <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary },
    referenceLayout && [styles.referenceSymbol, fontStyle('600')]]}>{currencySymbol}</Text>;
  return <View style={[styles.field, referenceLayout && styles.referenceField]}>
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary },
      referenceLayout && styles.referenceLabel]}>{label}</Text>
    <View style={referenceLayout ? styles.referenceRow : styles.amountRow}>
      {referenceLayout ? <View accessible={false} style={styles.referenceIcon}>{symbol}</View> : symbol}
      <InputField key={moneyInputKey} accessibilityLabel={label + ', ' + currencyCode} disabled={disabled}
        value={value} onChangeText={onChange} placeholder="0" keyboardType="decimal-pad"
        textRole={referenceLayout ? 'display-amount' : 'amount'} grow />
      {!referenceLayout && choices}
    </View>
    {referenceLayout && choices}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 0 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  currencyScroll: { flexGrow: 0, maxWidth: '56%' },
  currencyChoices: { gap: 6, alignItems: 'center' },
  currencyChoice: { minWidth: 38, minHeight: 44, paddingHorizontal: 8, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  referenceField: { gap: 2 },
  referenceRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: accountReferenceField.columnGap },
  referenceIcon: { width: accountReferenceField.iconSize, alignItems: 'center', justifyContent: 'center' },
  referenceLabel: { marginStart: accountReferenceField.labelInset },
  referenceSymbol: { fontSize: accountReferenceField.amountSize, fontWeight: '600', textAlign: 'center' },
  referenceCurrencyScroll: { marginStart: accountReferenceField.labelInset, flexGrow: 0 },
});
