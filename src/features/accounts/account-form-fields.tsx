import type { ReactNode, Ref } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { accountNameInput, accountAmountHint } from './account-form-presentation';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, inputTokens, typographyTokens } from '../../shared/theme/tokens';
import { CurrencySelector, type CurrencyChoice } from '../../shared/ui/currency-selector';
import { InputField } from '../../shared/ui/input-field';
import { useAmountField } from '../../shared/ui/use-amount-keypad';
import type { AccountAmountField } from './account-amount-save';
import type { EditorRevealHandle } from '../../shared/ui/editor-input-focus';
import { MaterialSymbol, type MaterialSymbolName } from '../../shared/ui/material-symbol';

const fieldSymbols = {
  rate: 'percent', tenure: 'schedule', details: 'notes',
  autoPay: 'currency_exchange_arrows',
  calendar_month: 'calendar_month', payments: 'payments', text_fields_alt: 'text_fields_alt',
} as const satisfies Record<string, MaterialSymbolName>;
type AccountFieldIconName = keyof typeof fieldSymbols;
type FieldLeading = { icon: AccountFieldIconName } | { symbol: string };

function AccountFieldIcon({ icon, color }: { icon: AccountFieldIconName; color: string }) {
  return <MaterialSymbol name={fieldSymbols[icon]} size={accountFormTokens.leading.iconSize} color={color} />;
}

type TextFieldProps = { label: string; value: string; disabled: boolean; onChange: (value: string) => void };
type MoneyFieldProps = TextFieldProps & {
  amountField: AccountAmountField;
  currencySymbol: string;
  currencyCode: CurrencyCode;
  moneyInputKey: string;
  currencyChoices?: readonly CurrencyChoice[];
  onAddCurrency?: () => void;
  allowNegative?: boolean;
};

/** One leading slot, label inset and row geometry across the six account forms. */
export function AccountFieldRow({ leading, label, reserveCaption = true, error, revealRef, children }: {
  leading: FieldLeading; label?: string; reserveCaption?: boolean; error?: string | null; revealRef?: Ref<EditorRevealHandle>; children: ReactNode;
}) {
  const { colors, fontStyle } = useAppTheme();
  const color = colors.textPrimary;
  return <View ref={revealRef} collapsable={revealRef ? false : undefined} style={styles.field}>
    {(label || reserveCaption) && <View style={styles.captionSlot}>
      {label && <Text style={[styles.label, typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>}
    </View>}
    <View style={styles.row}>
      <View accessible={false} style={styles.leading}>
        {'icon' in leading
          ? <AccountFieldIcon icon={leading.icon} color={color} />
          : <Text accessible={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
              style={[typographyTokens.accountCurrencySymbol, fontStyle('600'), styles.symbol, { color }]}>{leading.symbol}</Text>}
      </View>
      {children}
    </View>
    {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.fieldError, typographyTokens.caption, fontStyle('400'), { color: colors.destructive }]}>{error}</Text>}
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
      value={value} onChangeText={onChange} placeholder={label} {...accountNameInput} textRole="display-name" grow />
  </AccountFieldRow>;
}

export function AccountMoneyField({ label, value, disabled, onChange, currencySymbol, currencyCode, moneyInputKey, currencyChoices = [], onAddCurrency, allowNegative = false, amountField }: MoneyFieldProps) {
  const hint = accountAmountHint(currencyCode, allowNegative);
  const keypad = useAmountField({ fieldKey: moneyInputKey + ':' + label, field: amountField, formKey: moneyInputKey, label, currency: currencyCode, value, allowNegative, disabled, onChange });
  const choices = currencyChoices.length > 0 ? <CurrencySelector choices={currencyChoices} disabled={disabled} onAddCurrency={onAddCurrency} /> : null;
  return <AccountFieldRow label={label} leading={{ symbol: currencySymbol }} error={keypad.error} revealRef={keypad.revealRef}>
    <View style={[styles.amountInput, currencyChoices.length > 0 && styles.amountInputWithChoices]}>
      <InputField key={moneyInputKey} accessibilityLabel={label + ', ' + currencyCode} disabled={disabled}
        value={keypad.value} onChangeText={keypad.onChange} placeholder="0" accessibilityHint={hint}
        keyboardType={keypad.control ? 'default' : allowNegative ? Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric' : 'decimal-pad'}
        keyboardControl={keypad.control} autoCorrect={keypad.control ? false : undefined}
        textRole="display-amount" grow />
    </View>
    {choices}
  </AccountFieldRow>;
}

const styles = StyleSheet.create({
  field: { gap: accountFormTokens.leading.fieldGap },
  captionSlot: { minHeight: accountFormTokens.captionMinHeight, justifyContent: 'flex-end' },
  label: { marginStart: accountFormTokens.leading.labelInset, includeFontPadding: false },
  fieldError: { marginStart: accountFormTokens.leading.labelInset, includeFontPadding: false },
  row: { minHeight: accountFormTokens.fieldValueMinHeight, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.leading.columnGap },
  leading: { width: accountFormTokens.leading.slotWidth, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  symbol: { width: '100%', textAlign: 'center', includeFontPadding: false },
  valueText: { includeFontPadding: false },
  amountInput: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  amountInputWithChoices: { minWidth: accountFormTokens.amountInputMinWidth },
  dateValue: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: accountFormTokens.rowGap },
});
