import { Text } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { AccountFieldRow, AccountMoneyField, AccountNameField } from './account-form-fields';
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
    <AccountFieldRow label="Tenure (Optional)" leading={{ icon: 'tenure' }}>
      <InputField accessibilityLabel="Tenure (Months), optional" disabled={disabled}
        value={tenure} onChangeText={onTenure} keyboardType="number-pad" maxLength={INVESTMENT_TENURE_MAX_LENGTH}
        placeholder="0" textRole="display-amount" grow />
      <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Months</Text>
    </AccountFieldRow>
  </>;
}
