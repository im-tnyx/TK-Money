import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, inputTokens, typographyTokens } from '../../shared/theme/tokens';
import { CurrencySelector, type CurrencyChoice } from '../../shared/ui/currency-selector';
import { InputField } from '../../shared/ui/input-field';

const fieldIconPaths = {
  name: 'M5 16 L12 3 L19 16 M8 11 H16 M3 21 H21',
  calendar: 'M3 5 H21 V21 H3 Z M7 3 V7 M17 3 V7 M3 10 H21 M7 13 H9 M11 13 H13 M15 13 H17 M7 17 H9 M11 17 H13 M15 17 H17',
  rate: 'M3 19 L9 12 L13 16 L21 6 M15 6 H21 V12',
  tenure: 'M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 M12 6 V12 L16 14',
  payment: 'M3 5 H21 V19 H3 Z M3 10 H21 M6 15 H11',
  autoPay: 'M20 7 A9 9 0 0 0 4 8 M20 3 V7 H16 M4 17 A9 9 0 0 0 20 16 M4 21 V17 H8',
  details: 'M4 6 H20 M4 12 H20 M4 18 H15',
} as const;
type FieldLeading = { icon: keyof typeof fieldIconPaths } | { symbol: string };

type TextFieldProps = { label: string; value: string; disabled: boolean; onChange: (value: string) => void };
type MoneyFieldProps = TextFieldProps & {
  currencySymbol: string;
  currencyCode: CurrencyCode;
  moneyInputKey: string;
  currencyChoices?: readonly CurrencyChoice[];
};

/** One leading slot, label inset and row geometry across the six account forms. */
export function AccountFieldRow({ leading, label, muted = false, children }: {
  leading: FieldLeading; label?: string; muted?: boolean; children: ReactNode;
}) {
  const { colors, fontStyle } = useAppTheme();
  const color = muted ? colors.textSecondary : colors.textPrimary;
  return <View style={styles.field}>
    {label && <Text style={[styles.label, typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>}
    <View style={styles.row}>
      <View accessible={false} style={styles.leading}>
        {'icon' in leading
          ? <Svg accessible={false} width={accountFormTokens.leading.iconSize} height={accountFormTokens.leading.iconSize} viewBox="0 0 24 24">
              <Path d={fieldIconPaths[leading.icon]} fill="none" stroke={color} strokeWidth={accountFormTokens.leading.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          : <Text accessible={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
              style={[inputTokens.displayName, fontStyle('600'), styles.symbol, { color }]}>{leading.symbol}</Text>}
      </View>
      {children}
    </View>
  </View>;
}

/** Date displays use the same 24sp size and selected financial font as amount inputs. */
export function AccountDateValue({ value, suffix }: { value: string; suffix?: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.dateValue}>
    <Text style={[typographyTokens.financialAmount, inputTokens.displayAmount, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
    {suffix && <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{suffix}</Text>}
  </View>;
}

export function AccountNameField({ label, value, disabled, onChange }: TextFieldProps) {
  return <AccountFieldRow leading={{ icon: 'name' }}>
    <InputField accessibilityLabel={label} disabled={disabled}
      value={value} onChangeText={onChange} placeholder={label}
      textRole="display-name" grow />
  </AccountFieldRow>;
}

export function AccountMoneyField({ label, value, disabled, onChange, currencySymbol, currencyCode, moneyInputKey, currencyChoices = [] }: MoneyFieldProps) {
  const choices = currencyChoices.length > 0 ? <CurrencySelector choices={currencyChoices} disabled={disabled} /> : null;
  return <AccountFieldRow label={label} leading={{ symbol: currencySymbol }}>
    <View style={[styles.amountInput, currencyChoices.length > 0 && styles.amountInputWithChoices]}>
      <InputField key={moneyInputKey} accessibilityLabel={label + ', ' + currencyCode} disabled={disabled}
        value={value} onChangeText={onChange} placeholder="0" keyboardType="decimal-pad"
        textRole="display-amount" grow />
    </View>
    {choices}
  </AccountFieldRow>;
}

const styles = StyleSheet.create({
  field: { gap: accountFormTokens.leading.fieldGap },
  label: { marginStart: accountFormTokens.leading.labelInset },
  row: { minHeight: accountFormTokens.rowMinHeight, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.leading.columnGap },
  leading: { width: accountFormTokens.leading.iconSize, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  symbol: { textAlign: 'center' },
  amountInput: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  amountInputWithChoices: { minWidth: accountFormTokens.amountInputMinWidth },
  dateValue: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: accountFormTokens.rowGap },
});
