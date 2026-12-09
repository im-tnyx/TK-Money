import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, inputTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { Toggle } from '../../shared/ui/toggle';
import { DateChoiceGrid } from './date-choice-grid';
import { AccountDateValue, AccountFieldRow, AccountMoneyField, AccountNameField } from './account-form-fields';
import type { useAddAccount } from './use-add-account';

type CreditCardForm = NonNullable<ReturnType<typeof useAddAccount>['creditCardForm']>;
type DayPicker = NonNullable<ReturnType<typeof useAddAccount>['dayPicker']>;

export function CreditCardFields({ name, outstandingAmount, creditLimit, availableLimitDisplay, creditUtilizationDisplay, currencySymbol, currencyCode, moneyInputKey, currencyChoices, disabled, onName, onOutstandingAmount, onCreditLimit, days }: CreditCardForm) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, moneyInputKey, disabled };
  return <>
      <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
      <AccountMoneyField label="Outstanding Amount" value={outstandingAmount} onChange={onOutstandingAmount} {...currency} />
      <AccountMoneyField label="Total Credit Limit" value={creditLimit} onChange={onCreditLimit} {...currency} currencyChoices={currencyChoices} />
      {days.map(({ field, label, value, expanded, disabled: dayDisabled, onOpen }) =>
        <Pressable key={field} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value + ' of every month' }}
          accessibilityState={{ expanded, disabled: dayDisabled }} disabled={dayDisabled} onPress={onOpen}
          style={({ pressed }) => (pressed || dayDisabled) && styles.muted}>
          <AccountFieldRow label={label} leading={{ icon: 'calendar_month' }}>
            <AccountDateValue value={value} suffix="of every month" />
          </AccountFieldRow>
        </Pressable>)}
    {/* Read-only calculated values, not additional inputs or issuer observations. */}
    <View style={styles.calculatedRow}>
      <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Available Limit</Text>
      <Text accessibilityLabel={'Calculated Available Limit: ' + (availableLimitDisplay ?? 'Unavailable')}
        style={[typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{availableLimitDisplay ?? 'Unavailable'}</Text>
    </View>
    <View style={styles.calculatedRow}>
      <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Credit Utilization</Text>
      <Text accessibilityLabel={'Calculated Credit Utilization: ' + (creditUtilizationDisplay ?? 'Unavailable')}
        style={[typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{creditUtilizationDisplay ?? 'Unavailable'}</Text>
    </View>
    {/* Payment placeholders remain disabled until the financial contract is implemented. */}
    <View accessible accessibilityLabel="Payment From" accessibilityValue={{ text: 'Payment' }} accessibilityState={{ disabled: true }}>
      <AccountFieldRow label="From" leading={{ icon: 'payments' }}>
        <Text style={[styles.rowLabel, inputTokens.displayName, fontStyle('600'), { color: colors.textSecondary }]}>Payment</Text>
      </AccountFieldRow>
    </View>
    <AccountFieldRow leading={{ icon: 'autoPay' }} reserveCaption={false}>
      <Text style={[styles.rowLabel, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Auto Pay</Text>
      <Toggle value={false} disabled accessibilityLabel="Auto Pay" accessibilityHint="Not available yet" />
    </AccountFieldRow>
  </>;
}

export function CardDayChoices({ choices }: DayPicker) {
  return <DateChoiceGrid choices={choices} />;
}

const styles = StyleSheet.create({
  calculatedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between',
    paddingStart: accountFormTokens.leading.labelInset, gap: accountFormTokens.rowGap },
  rowLabel: { flex: 1, flexShrink: 1, includeFontPadding: false },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
