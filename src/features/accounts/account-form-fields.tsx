import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, inputTokens, typographyTokens } from '../../shared/theme/tokens';
import { CurrencySelector, type CurrencyChoice } from '../../shared/ui/currency-selector';
import { CurrencyExchangeIcon } from '../../shared/ui/currency-exchange-icon';
import { InputField } from '../../shared/ui/input-field';
import { MaterialSymbol, type MaterialSymbolName } from '../../shared/ui/material-symbol';

const fieldSymbols = {
  rate: 'percent', tenure: 'schedule', details: 'notes',
  calendar_month: 'calendar_month', payments: 'payments', text_fields_alt: 'text_fields_alt',
} as const satisfies Record<string, MaterialSymbolName>;
type AccountFieldIconName = keyof typeof fieldSymbols;
type FieldLeading = { icon: AccountFieldIconName } | { symbol: string } | { currencyExchange: CurrencyCode };

function AccountFieldIcon({ icon, color }: { icon: AccountFieldIconName; color: string }) {
  return <MaterialSymbol name={fieldSymbols[icon]} size={accountFormTokens.leading.iconSize} color={color} />;
}

type TextFieldProps = { label: string; value: string; disabled: boolean; onChange: (value: string) => void };
type MoneyFieldProps = TextFieldProps & {
  currencySymbol: string;
  currencyCode: CurrencyCode;
  moneyInputKey: string;
  currencyChoices?: readonly CurrencyChoice[];
};

/** One leading slot, label inset and row geometry across the six account forms. */
export function AccountFieldRow({ leading, label, reserveCaption = true, children }: {
  leading: FieldLeading; label?: string; reserveCaption?: boolean; children: ReactNode;
}) {
  const { colors, fontStyle } = useAppTheme();
  const color = colors.textPrimary;
  return <View style={styles.field}>
    {(label || reserveCaption) && <View style={styles.captionSlot}>
      {label && <Text style={[styles.label, typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>}
    </View>}
    <View style={styles.row}>
      <View accessible={false} style={styles.leading}>
        {'currencyExchange' in leading
          ? <CurrencyExchangeIcon code={leading.currencyExchange} size={accountFormTokens.leading.iconSize} color={color} />
          : 'icon' in leading ? <AccountFieldIcon icon={leading.icon} color={color} />
          : <Text accessible={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
              style={[typographyTokens.accountCurrencySymbol, fontStyle('600'), styles.symbol, { color }]}>{leading.symbol}</Text>}
      </View>
      {children}
    </View>
  </View>;
}

/** Date displays use the same 24sp size and selected financial font as amount inputs. */
export function AccountDateValue({ value, suffix }: { value: string; suffix?: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.dateValue}>
    <Text style={[styles.valueText, typographyTokens.financialAmount, inputTokens.displayAmount, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
    {suffix && <Text style={[styles.valueText, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{suffix}</Text>}
  </View>;
}

export function AccountNameField({ label, value, disabled, onChange }: TextFieldProps) {
  return <AccountFieldRow leading={{ icon: 'text_fields_alt' }} reserveCaption={false}>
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
  captionSlot: { minHeight: accountFormTokens.captionMinHeight, justifyContent: 'flex-end' },
  label: { marginStart: accountFormTokens.leading.labelInset, includeFontPadding: false },
  row: { minHeight: accountFormTokens.fieldValueMinHeight, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.leading.columnGap },
  leading: { width: accountFormTokens.leading.slotWidth, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  symbol: { width: '100%', textAlign: 'center', includeFontPadding: false },
  valueText: { includeFontPadding: false },
  amountInput: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  amountInputWithChoices: { minWidth: accountFormTokens.amountInputMinWidth },
  dateValue: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: accountFormTokens.rowGap },
});
