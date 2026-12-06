import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, inputTokens, typographyTokens } from '../../shared/theme/tokens';
import { CurrencySelector, type CurrencyChoice } from '../../shared/ui/currency-selector';
import { InputField } from '../../shared/ui/input-field';

/** Feature-local reference geometry; opt in per form without changing the standard fields. */
export const accountReferenceField = { ...accountFormTokens.reference, amountSize: inputTokens.displayAmount.fontSize, daySize: accountFormTokens.date.daySize } as const;

type TextFieldProps = { label: string; value: string; disabled: boolean; onChange: (value: string) => void; referenceLayout?: boolean };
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
  const choices = currencyChoices.length > 0 ? <CurrencySelector choices={currencyChoices} disabled={disabled} /> : null;
  const symbol = <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary },
    referenceLayout && [styles.referenceSymbol, fontStyle('600')]]}>{currencySymbol}</Text>;
  return <View style={[styles.field, referenceLayout && styles.referenceField]}>
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary },
      referenceLayout && styles.referenceLabel]}>{label}</Text>
    <View style={referenceLayout ? styles.referenceRow : styles.amountRow}>
      {referenceLayout ? <View accessible={false} style={styles.referenceIcon}>{symbol}</View> : symbol}
      <View style={[styles.amountInput, currencyChoices.length > 0 && styles.amountInputWithChoices]}>
        <InputField key={moneyInputKey} accessibilityLabel={label + ', ' + currencyCode} disabled={disabled}
          value={value} onChangeText={onChange} placeholder="0" keyboardType="decimal-pad"
          textRole={referenceLayout ? 'display-amount' : 'amount'} grow />
      </View>
      {choices}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: accountFormTokens.fieldGap },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.rowGap },
  referenceField: { gap: accountFormTokens.reference.fieldGap },
  referenceRow: { minHeight: accountFormTokens.rowMinHeight, flexDirection: 'row', alignItems: 'center', gap: accountReferenceField.columnGap },
  referenceIcon: { width: accountReferenceField.iconSize, alignItems: 'center', justifyContent: 'center' },
  referenceLabel: { marginStart: accountReferenceField.labelInset },
  referenceSymbol: { fontSize: accountReferenceField.amountSize, fontWeight: '600', textAlign: 'center' },
  amountInput: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  amountInputWithChoices: { minWidth: accountFormTokens.amountInputMinWidth },
});
