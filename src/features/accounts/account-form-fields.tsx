import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, inputTokens, typographyTokens } from '../../shared/theme/tokens';
import { CurrencySelector, type CurrencyChoice } from '../../shared/ui/currency-selector';
import { InputField } from '../../shared/ui/input-field';
import { MaterialSymbol, type MaterialSymbolName } from '../../shared/ui/material-symbol';

const fieldIconPaths = {
  rate: 'M3 19 L9 12 L13 16 L21 6 M15 6 H21 V12',
  tenure: 'M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 M12 6 V12 L16 14',
  autoPay: 'M20 7 A9 9 0 0 0 4 8 M20 3 V7 H16 M4 17 A9 9 0 0 0 20 16 M4 21 V17 H8',
  details: 'M4 6 H20 M4 12 H20 M4 18 H15',
} as const;
type AccountFieldIconName = keyof typeof fieldIconPaths | Extract<MaterialSymbolName, 'calendar_month' | 'payments' | 'text_fields_alt'>;
type FieldLeading = { icon: AccountFieldIconName } | { symbol: string };

function AccountFieldIcon({ icon, color }: { icon: AccountFieldIconName; color: string }) {
  if (icon === 'calendar_month' || icon === 'payments' || icon === 'text_fields_alt') {
    return <MaterialSymbol name={icon} size={accountFormTokens.leading.iconSize} color={color} />;
  }
  return <Svg accessible={false} width={accountFormTokens.leading.iconSize} height={accountFormTokens.leading.iconSize} viewBox="0 0 24 24">
    <Path d={fieldIconPaths[icon]} fill="none" stroke={color} strokeWidth={accountFormTokens.leading.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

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
          ? <AccountFieldIcon icon={leading.icon} color={color} />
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
  return <AccountFieldRow leading={{ icon: 'text_fields_alt' }}>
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
