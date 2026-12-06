import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import { CalendarDateField } from './calendar-date-choices';
import type { useAddAccount } from './use-add-account';

type LoanForm = NonNullable<ReturnType<typeof useAddAccount>['loanForm']>;

export function LoanFields({ name, principal, emiAmount, fees, interestRate, firstEmiDate, dateExpanded, dateDisabled, moreDetailsOpen, currencySymbol, currencyCode, moneyInputKey, currencyChoices, disabled, onName, onPrincipal, onEmiAmount, onFees, onInterestRate, onOpenDate, onToggleDetails }: LoanForm) {
  const { colors, fontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, moneyInputKey, disabled };
  return <>
    <AccountNameField label="Loan Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Loan Amount" value={principal} onChange={onPrincipal} {...currency} currencyChoices={currencyChoices} />
    <AccountMoneyField label="EMI Amount (Optional)" value={emiAmount} onChange={onEmiAmount} {...currency} />
    <CalendarDateField label="First EMI Date" value={firstEmiDate} expanded={dateExpanded} disabled={dateDisabled} onOpen={onOpenDate} />
    <Pressable accessibilityRole="button" accessibilityLabel="More Details" accessibilityState={{ expanded: moreDetailsOpen, disabled }}
      disabled={disabled} onPress={onToggleDetails} style={({ pressed }) => [styles.row, (pressed || disabled) && styles.muted]}>
      <Text style={[styles.label, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>More Details</Text>
      <AccountDisclosureChevron expanded={moreDetailsOpen} />
    </Pressable>
    {moreDetailsOpen && <>
      <AccountMoneyField label="Processing Fees (Optional)" value={fees} onChange={onFees} {...currency} />
      <View style={styles.field}>
        <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Interest Rate (%) (Optional)</Text>
        <View style={styles.row}>
          <InputField accessibilityLabel="Interest Rate (%), optional" disabled={disabled}
            value={interestRate} onChangeText={onInterestRate} keyboardType="decimal-pad" placeholder="0"
            textRole="amount" grow />
          <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>%</Text>
        </View>
      </View>
    </>}
  </>;
}

const styles = StyleSheet.create({
  row: { minHeight: accountFormTokens.rowMinHeight, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.rowGap },
  label: { flex: 1, flexShrink: 1 },
  field: { gap: accountFormTokens.fieldGap },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
