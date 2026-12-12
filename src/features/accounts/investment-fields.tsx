import { InputField } from '../../shared/ui/input-field';
import { AccountFieldRow, AccountMoneyField, AccountNameField } from './account-form-fields';
import { CalendarDateField } from './calendar-date-choices';
import { INVESTMENT_TENURE_MAX_LENGTH } from './investment-draft';
import type { useAddAccount } from './use-add-account';

type InvestmentForm = NonNullable<ReturnType<typeof useAddAccount>['investmentForm']>;

export function InvestmentFields({ name, amount, startDate, startDateDisplay, dateExpanded, dateDisabled, tenure, currencySymbol, currencyCode, moneyInputKey, currencyChoices, onAddCurrency, disabled, onName, onAmount, onTenure, onOpenDate }: InvestmentForm) {
  return <>
    <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Amount" value={amount} disabled={disabled} onChange={onAmount}
      currencySymbol={currencySymbol} currencyCode={currencyCode} moneyInputKey={moneyInputKey} currencyChoices={currencyChoices} onAddCurrency={onAddCurrency} amountField="amount" />
    <CalendarDateField label="Start Date" value={startDate} expanded={dateExpanded} disabled={dateDisabled} onOpen={onOpenDate}
      display={startDateDisplay} showChevron={false} />
    <AccountFieldRow label="Tenure (Months, Optional)" leading={{ icon: 'tenure' }}>
      <InputField accessibilityLabel="Tenure (Months), optional" disabled={disabled}
        value={tenure} onChangeText={onTenure} keyboardType="number-pad" maxLength={INVESTMENT_TENURE_MAX_LENGTH}
        placeholder="0" textRole="display-amount" grow />
    </AccountFieldRow>
  </>;
}
