import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import { accountReferenceField, AccountMoneyField, AccountNameField } from './account-form-fields';
import type { useAddAccount } from './use-add-account';

type CreditCardForm = NonNullable<ReturnType<typeof useAddAccount>['creditCardForm']>;
type DayPicker = NonNullable<ReturnType<typeof useAddAccount>['dayPicker']>;

export function CreditCardFields({ name, availableLimit, creditLimit, currencySymbol, currencyCode, currencyChoices, disabled, onName, onAvailableLimit, onCreditLimit, days }: CreditCardForm) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, disabled };
  return <>
    <View style={styles.referenceCard}>
      <SurfaceBackground />
      <AccountNameField label="Name" referenceLayout value={name} disabled={disabled} onChange={onName} />
      <AccountMoneyField label="Current Available Limit" referenceLayout value={availableLimit} onChange={onAvailableLimit} {...currency} />
      <AccountMoneyField label="Total Credit Limit" referenceLayout value={creditLimit} onChange={onCreditLimit} {...currency} currencyChoices={currencyChoices} />
      {days.map(({ field, label, value, expanded, disabled: dayDisabled, onOpen }) =>
        <Pressable key={field} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value + ' of every month' }}
          accessibilityState={{ expanded, disabled: dayDisabled }} disabled={dayDisabled} onPress={onOpen}
          style={({ pressed }) => [styles.referenceDate, (pressed || dayDisabled) && styles.muted]}>
          <Text style={[styles.referenceLabel, typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
          <View style={styles.referenceDateRow}>
            <Svg accessible={false} width={accountReferenceField.iconSize} height={accountReferenceField.iconSize} viewBox="0 0 24 24">
              <Path d="M3 5 H21 V21 H3 Z M7 3 V7 M17 3 V7 M3 10 H21 M7 13 H9 M11 13 H13 M15 13 H17 M7 17 H9 M11 17 H13 M15 17 H17"
                fill="none" stroke={colors.textPrimary} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <View style={styles.referenceDateValue}>
              <Text style={[typographyTokens.financialAmount, styles.referenceDay, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
              <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>of every month</Text>
            </View>
            <AccountDisclosureChevron expanded={expanded} />
          </View>
        </Pressable>)}
    </View>
    {/* The earlier disabled payment placeholders are outside the screenshot's visible reference card. */}
    <View accessible accessibilityLabel="Payment From" accessibilityValue={{ text: 'Payment' }} accessibilityState={{ disabled: true }} style={styles.from}>
      <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>From</Text>
      <View style={styles.paymentValue}>
        <Svg accessible={false} width={20} height={20} viewBox="0 0 24 24">
          <Path d="M3 5 H21 V19 H3 Z M3 10 H21 M6 15 H11" fill="none" stroke={colors.textSecondary} strokeWidth={1.7} strokeLinejoin="round" />
        </Svg>
        <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>Payment</Text>
      </View>
    </View>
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
  referenceCard: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden', padding: layout.cardHorizontalPadding, gap: 24 },
  referenceDate: { gap: 2 },
  referenceLabel: { marginStart: accountReferenceField.labelInset },
  referenceDateRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: accountReferenceField.columnGap },
  referenceDateValue: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  referenceDay: { fontSize: accountReferenceField.daySize, fontWeight: '600' },
  from: { gap: 0 },
  paymentValue: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { flex: 1, flexShrink: 1 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  day: { minHeight: 44, minWidth: 44, flexBasis: '17%', flexGrow: 1, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  muted: { opacity: 0.6 },
});
