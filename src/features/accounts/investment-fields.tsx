import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import { CalendarDateField } from './calendar-date-choices';
import { INVESTMENT_TENURE_MAX_LENGTH } from './investment-draft';
import type { useAddAccount } from './use-add-account';

type InvestmentForm = NonNullable<ReturnType<typeof useAddAccount>['investmentForm']>;

export function InvestmentFields({ name, amount, startDate, dateExpanded, dateDisabled, tenure, currencySymbol, currencyCode, moneyInputKey, currencyChoices, disabled, onName, onAmount, onTenure, onOpenDate }: InvestmentForm) {
  const { colors, fontStyle } = useAppTheme();
  return <>
    <AccountNameField label="Account Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Amount" value={amount} disabled={disabled} onChange={onAmount}
      currencySymbol={currencySymbol} currencyCode={currencyCode} moneyInputKey={moneyInputKey} currencyChoices={currencyChoices} />
    <CalendarDateField label="Start Date" value={startDate} expanded={dateExpanded} disabled={dateDisabled} onOpen={onOpenDate} />
    <View style={styles.field}>
      <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Tenure (Optional)</Text>
      <View style={styles.row}>
        <InputField accessibilityLabel="Tenure (Months), optional" disabled={disabled}
          value={tenure} onChangeText={onTenure} keyboardType="number-pad" maxLength={INVESTMENT_TENURE_MAX_LENGTH}
          placeholder="0" textRole="amount" grow />
        <Text accessible={false} style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Months</Text>
      </View>
    </View>
  </>;
}

const styles = StyleSheet.create({
  field: { gap: accountFormTokens.fieldGap },
  row: { minHeight: accountFormTokens.rowMinHeight, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.rowGap },
});
