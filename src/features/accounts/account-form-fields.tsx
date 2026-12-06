import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';

type TextFieldProps = { label: string; value: string; disabled: boolean; onChange: (value: string) => void };
type CurrencyChoice = { code: CurrencyCode; symbol: string; selected: boolean; onSelect: () => void };
type MoneyFieldProps = TextFieldProps & {
  currencySymbol: string;
  currencyCode: CurrencyCode;
  currencyChoices?: readonly CurrencyChoice[];
};

export function AccountNameField({ label, value, disabled, onChange }: TextFieldProps) {
  const { colors, fontStyle } = useAppTheme();
  return <TextInput accessibilityLabel={label} accessibilityState={{ disabled }} editable={!disabled}
    value={value} onChangeText={onChange} placeholder={label} placeholderTextColor={colors.textSecondary}
    style={[styles.input, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]} />;
}

export function AccountMoneyField({ label, value, disabled, onChange, currencySymbol, currencyCode, currencyChoices = [] }: MoneyFieldProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.field}>
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <View style={styles.amountRow}>
      <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{currencySymbol}</Text>
      <TextInput key={currencyCode} accessibilityLabel={label + ', ' + currencyCode} accessibilityState={{ disabled }} editable={!disabled}
        value={value} onChangeText={onChange} placeholder="0" placeholderTextColor={colors.textSecondary}
        keyboardType="decimal-pad" style={[styles.input, styles.amount, typographyTokens.financialAmount, fontStyle('400'), { color: colors.textPrimary }]} />
      {currencyChoices.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        style={styles.currencyScroll} contentContainerStyle={styles.currencyChoices}>
        {currencyChoices.map(({ code, symbol, selected, onSelect }) =>
          <Pressable key={code} accessibilityRole="radio" accessibilityLabel={code + ' currency'} accessibilityState={{ checked: selected, disabled }}
            disabled={disabled} onPress={onSelect} style={[styles.currencyChoice, { borderColor: selected ? colors.accent : colors.surfaceBorder }]}>
            <Text style={[typographyTokens.secondary, fontStyle('400'), { color: selected ? colors.accent : colors.textPrimary }]}>{symbol}</Text>
          </Pressable>)}
      </ScrollView>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 0 },
  input: { minHeight: 46, paddingHorizontal: 0, paddingVertical: 8 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amount: { flex: 1, minWidth: 0 },
  currencyScroll: { flexGrow: 0, maxWidth: '56%' },
  currencyChoices: { gap: 6, alignItems: 'center' },
  currencyChoice: { minWidth: 38, minHeight: 44, paddingHorizontal: 8, borderWidth: 1, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
});
