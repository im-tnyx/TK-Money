import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { DateChoiceGrid } from './date-choice-grid';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import { AccountDateValue, AccountFieldRow, AccountMoneyField, AccountNameField } from './account-form-fields';
import type { useAddAccount } from './use-add-account';

type CreditCardForm = NonNullable<ReturnType<typeof useAddAccount>['creditCardForm']>;
type DayPicker = NonNullable<ReturnType<typeof useAddAccount>['dayPicker']>;

export function CreditCardFields({ name, availableLimit, creditLimit, currencySymbol, currencyCode, moneyInputKey, currencyChoices, disabled, onName, onAvailableLimit, onCreditLimit, days }: CreditCardForm) {
  const { colors, fontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, moneyInputKey, disabled };
  return <>
      <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
      <AccountMoneyField label="Current Available Limit" value={availableLimit} onChange={onAvailableLimit} {...currency} />
      <AccountMoneyField label="Total Credit Limit" value={creditLimit} onChange={onCreditLimit} {...currency} currencyChoices={currencyChoices} />
      {days.map(({ field, label, value, expanded, disabled: dayDisabled, onOpen }) =>
        <Pressable key={field} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value + ' of every month' }}
          accessibilityState={{ expanded, disabled: dayDisabled }} disabled={dayDisabled} onPress={onOpen}
          style={({ pressed }) => (pressed || dayDisabled) && styles.muted}>
          <AccountFieldRow label={label} leading={{ icon: 'calendar_month' }}>
            <AccountDateValue value={value} suffix="of every month" />
            <AccountDisclosureChevron expanded={expanded} />
          </AccountFieldRow>
        </Pressable>)}
    {/* Payment placeholders remain disabled until the financial contract is implemented. */}
    <View accessible accessibilityLabel="Payment From" accessibilityValue={{ text: 'Payment' }} accessibilityState={{ disabled: true }}>
      <AccountFieldRow label="From" leading={{ icon: 'payments' }} muted>
        <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Payment</Text>
      </AccountFieldRow>
    </View>
    <AccountFieldRow leading={{ icon: 'autoPay' }} muted>
      <Text style={[styles.rowLabel, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Auto Pay</Text>
      <Switch accessibilityRole="switch" accessibilityLabel="Auto Pay" accessibilityHint="Not available yet"
        accessibilityState={{ disabled: true, checked: false }} disabled value={false}
        trackColor={{ false: colors.surfaceBorder }} ios_backgroundColor={colors.surfaceBorder} />
    </AccountFieldRow>
  </>;
}

export function CardDayChoices({ choices }: DayPicker) {
  return <DateChoiceGrid choices={choices} />;
}

const styles = StyleSheet.create({
  rowLabel: { flex: 1, flexShrink: 1 },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
