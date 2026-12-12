import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { Card } from '../../shared/ui/card';
import { DateChoiceGrid } from './date-choice-grid';
import { AccountDateValue, AccountFieldRow, AccountMoneyField, AccountNameField } from './account-form-fields';
import type { useAddAccount } from './use-add-account';

type CreditCardForm = NonNullable<ReturnType<typeof useAddAccount>['creditCardForm']>;
type DayPicker = NonNullable<ReturnType<typeof useAddAccount>['dayPicker']>;

export function CreditCardFields({ name, outstandingAmount, creditLimit, availableLimitDisplay, creditUtilizationDisplay, creditUtilizationBasisPoints, currencySymbol, currencyCode, moneyInputKey, currencyChoices, onAddCurrency, disabled, onName, onOutstandingAmount, onCreditLimit, days }: CreditCardForm) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, moneyInputKey, disabled };
  return <>
      <AccountNameField label="Name" value={name} disabled={disabled} onChange={onName} />
      <AccountMoneyField label="Outstanding Amount" value={outstandingAmount} onChange={onOutstandingAmount} {...currency} amountField="outstandingAmount" />
      <AccountMoneyField label="Total Credit Limit" value={creditLimit} onChange={onCreditLimit} {...currency} currencyChoices={currencyChoices} onAddCurrency={onAddCurrency} amountField="creditLimit" />
      {days.map(({ field, label, value, expanded, disabled: dayDisabled, onOpen }) =>
        <Pressable key={field} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value + ' of every month' }}
          accessibilityState={{ expanded, disabled: dayDisabled }} disabled={dayDisabled} onPress={onOpen}
          style={({ pressed }) => (pressed || dayDisabled) && styles.muted}>
          <AccountFieldRow label={label} leading={{ icon: 'calendar_month' }}>
            <AccountDateValue value={value} suffix="of every month" />
          </AccountFieldRow>
        </Pressable>)}
    {/* Only the final calculated section uses a Card. Payment setup is deferred. */}
    <Card layout="content" border="outline">
      <View style={styles.calculatedContent}>
        <Text accessibilityRole="header" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Calculated values</Text>
        <View style={styles.calculatedRow}>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Available Limit</Text>
          <Text accessibilityLabel={'Calculated Available Limit: ' + (availableLimitDisplay ?? 'Not calculated')}
            style={[styles.calculatedValue, typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }]}>{availableLimitDisplay ?? '\u2014'}</Text>
        </View>
        <View style={styles.calculatedRow}>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Credit Utilization</Text>
          <Text accessibilityLabel={'Calculated Credit Utilization: ' + (creditUtilizationDisplay ?? 'Not calculated')}
            style={[styles.calculatedValue, typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }]}>{creditUtilizationDisplay ?? '\u2014'}</Text>
        </View>
        {creditUtilizationBasisPoints !== null && <View accessible={false} pointerEvents="none"
          style={[styles.utilizationTrack, { backgroundColor: colors.surfaceBorder }]}>
          <View style={[styles.utilizationFill, {
            width: `${creditUtilizationBasisPoints / 100}%` as const, backgroundColor: colors.accent,
          }]} />
        </View>}
      </View>
    </Card>
  </>;
}

export function CardDayChoices({ choices }: DayPicker) {
  return <DateChoiceGrid choices={choices} />;
}

const styles = StyleSheet.create({
  calculatedContent: { gap: accountFormTokens.calculatedValues.rowGap },
  calculatedRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between',
    gap: accountFormTokens.rowGap },
  calculatedValue: { flexShrink: 1, textAlign: 'right' },
  utilizationTrack: { height: accountFormTokens.calculatedValues.trackHeight,
    borderRadius: accountFormTokens.calculatedValues.trackRadius, overflow: 'hidden' },
  utilizationFill: { height: '100%', borderRadius: accountFormTokens.calculatedValues.trackRadius },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
