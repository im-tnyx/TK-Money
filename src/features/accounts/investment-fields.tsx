import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import { CalendarDateField } from './calendar-date-choices';
import { INVESTMENT_TENURE_MAX_LENGTH } from './investment-draft';
import type { useAddAccount } from './use-add-account';

type InvestmentForm = NonNullable<ReturnType<typeof useAddAccount>['investmentForm']>;

export function InvestmentFields({ name, amount, startDate, dateExpanded, dateDisabled, tenure, currencySymbol, currencyCode, currencyChoices, disabled, onName, onAmount, onTenure, onOpenDate }: InvestmentForm) {
  const { colors, fontStyle } = useAppTheme();
  return <>
    <AccountNameField label="Account Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Amount" value={amount} disabled={disabled} onChange={onAmount}
      currencySymbol={currencySymbol} currencyCode={currencyCode} currencyChoices={currencyChoices} />
    <CalendarDateField label="Start Date" value={startDate} expanded={dateExpanded} disabled={dateDisabled} onOpen={onOpenDate} />
    <View style={styles.field}>
      <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Tenure (Optional)</Text>
      <View style={styles.row}>
        <TextInput accessibilityLabel="Tenure (Months), optional" accessibilityState={{ disabled }} editable={!disabled}
          value={tenure} onChangeText={onTenure} keyboardType="number-pad" maxLength={INVESTMENT_TENURE_MAX_LENGTH}
          placeholder="0" placeholderTextColor={colors.textSecondary}
          style={[styles.input, typographyTokens.financialAmount, fontStyle('400'), { color: colors.textPrimary }]} />
        <Text accessible={false} style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Months</Text>
      </View>
    </View>
  </>;
}

const styles = StyleSheet.create({
  field: { gap: 0 },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 0, paddingVertical: 8 },
});
