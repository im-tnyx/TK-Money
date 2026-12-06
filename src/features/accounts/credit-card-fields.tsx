import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import type { useAddAccount } from './use-add-account';

type CreditCardForm = NonNullable<ReturnType<typeof useAddAccount>['creditCardForm']>;
type DayPicker = NonNullable<ReturnType<typeof useAddAccount>['dayPicker']>;

export function CreditCardFields({ name, outstanding, creditLimit, currencySymbol, currencyCode, currencyChoices, disabled, onName, onOutstanding, onCreditLimit, days }: CreditCardForm) {
  const { colors, fontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, disabled };
  return <>
    <AccountNameField label="Card Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Opening Outstanding" value={outstanding} onChange={onOutstanding} {...currency} />
    <AccountMoneyField label="Total Credit Limit" value={creditLimit} onChange={onCreditLimit} {...currency} currencyChoices={currencyChoices} />
    <View accessible accessibilityLabel="Payment From" accessibilityValue={{ text: 'Payment' }} accessibilityState={{ disabled: true }} style={styles.from}>
      <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>From</Text>
      <View style={styles.paymentValue}>
        <Svg accessible={false} width={20} height={20} viewBox="0 0 24 24">
          <Path d="M3 5 H21 V19 H3 Z M3 10 H21 M6 15 H11" fill="none" stroke={colors.textSecondary} strokeWidth={1.7} strokeLinejoin="round" />
        </Svg>
        <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Payment</Text>
      </View>
    </View>
    {days.map(({ field, label, value, disabled: dayDisabled, onOpen }) =>
      <Pressable key={field} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value }}
        accessibilityState={{ disabled: dayDisabled }} disabled={dayDisabled} onPress={onOpen}
        style={({ pressed }) => [styles.row, (pressed || dayDisabled) && styles.muted]}>
        <Svg accessible={false} width={20} height={20} viewBox="0 0 24 24">
          <Path d="M3 5 H21 V21 H3 Z M7 3 V7 M17 3 V7 M3 10 H21" fill="none" stroke={colors.textSecondary} strokeWidth={1.7} strokeLinejoin="round" />
        </Svg>
        <Text style={[styles.rowLabel, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{label}</Text>
        <Text style={[typographyTokens.financialAmount, fontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
        <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
          <Path d="M4 7 L10 13 L16 7" fill="none" stroke={colors.textSecondary} strokeWidth={2} />
        </Svg>
      </Pressable>)}
    <View style={styles.row}>
      <Text style={[styles.rowLabel, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Auto Pay</Text>
      <Switch accessibilityRole="switch" accessibilityLabel="Auto Pay" accessibilityHint="Not available yet"
        accessibilityState={{ disabled: true, checked: false }} disabled value={false}
        trackColor={{ false: colors.surfaceBorder }} ios_backgroundColor={colors.surfaceBorder} />
    </View>
  </>;
}

export function CardDayChoices({ choices }: DayPicker) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.days}>
    {choices.map(({ day, label, selected, disabled, onSelect }) =>
      <Pressable key={day} accessibilityRole="radio" accessibilityLabel={'Day ' + label}
        accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onSelect}
        style={({ pressed }) => [styles.day, { borderColor: selected ? colors.accent : colors.surfaceBorder }, (pressed || disabled) && styles.muted]}>
        <Text style={[typographyTokens.financialAmount, fontStyle('600'), { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
      </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  from: { gap: 0 },
  paymentValue: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { flex: 1, flexShrink: 1 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  day: { minHeight: 44, minWidth: 44, flexBasis: '17%', flexGrow: 1, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  muted: { opacity: 0.6 },
});
