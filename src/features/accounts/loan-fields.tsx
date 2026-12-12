import { Pressable, StyleSheet, Text } from 'react-native';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { AccountFieldRow, AccountMoneyField, AccountNameField } from './account-form-fields';
import { CalendarDateField } from './calendar-date-choices';
import type { useAddAccount } from './use-add-account';

type LoanForm = NonNullable<ReturnType<typeof useAddAccount>['loanForm']>;

export function LoanFields({ name, principal, emiAmount, fees, otherCharges, interestRate, startDate, startDateDisplay, startDateExpanded, firstEmiDate, firstEmiDateDisplay, dateExpanded, dateDisabled, moreDetailsOpen, currencySymbol, currencyCode, moneyInputKey, currencyChoices, onAddCurrency, disabled, onName, onPrincipal, onEmiAmount, onFees, onOtherCharges, onInterestRate, onOpenStartDate, onOpenDate, onToggleDetails }: LoanForm) {
  const { colors, fontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, moneyInputKey, disabled };
  return <>
    <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Loan Amount" value={principal} onChange={onPrincipal} {...currency} currencyChoices={currencyChoices} onAddCurrency={onAddCurrency} amountField="principal" />
    <AccountMoneyField label="EMI Amount (Optional)" value={emiAmount} onChange={onEmiAmount} {...currency} amountField="emiAmount" />
    <CalendarDateField label="Loan Start Date" value={startDate} expanded={startDateExpanded} disabled={dateDisabled} onOpen={onOpenStartDate}
      display={startDateDisplay} showChevron={false} />
    <CalendarDateField label="First EMI Date" value={firstEmiDate} expanded={dateExpanded} disabled={dateDisabled} onOpen={onOpenDate}
      display={firstEmiDateDisplay} showChevron={false} />
    <Pressable accessibilityRole="button" accessibilityLabel="More Details" accessibilityHint="Annual interest rate needed for Basic Loan calculation, plus optional fees and charges" accessibilityState={{ expanded: moreDetailsOpen, disabled }}
      disabled={disabled} onPress={onToggleDetails} style={({ pressed }) => (pressed || disabled) && styles.muted}>
      <AccountFieldRow leading={{ icon: 'details' }}>
        <Text style={[styles.label, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>More Details</Text>
        <AccountDisclosureChevron expanded={moreDetailsOpen} />
      </AccountFieldRow>
    </Pressable>
    {moreDetailsOpen && <>
      <AccountMoneyField label="Processing Fees (Optional)" value={fees} onChange={onFees} {...currency} amountField="fees" />
      <AccountMoneyField label="Other Charges (Optional)" value={otherCharges} onChange={onOtherCharges} {...currency} amountField="otherCharges" />
      <AccountFieldRow label="Interest Rate (%) (Optional)" leading={{ icon: 'rate' }}>
        <InputField accessibilityLabel="Interest Rate (%), optional" disabled={disabled}
          value={interestRate} onChangeText={onInterestRate} keyboardType="decimal-pad" placeholder="0"
          textRole="display-amount" grow />
      </AccountFieldRow>
    </>}
  </>;
}

const styles = StyleSheet.create({
  label: { flex: 1, flexShrink: 1 },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
