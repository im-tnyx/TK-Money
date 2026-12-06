import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { AccountMoneyField, AccountNameField } from './account-form-fields';
import type { useAddAccount } from './use-add-account';

type LoanForm = NonNullable<ReturnType<typeof useAddAccount>['loanForm']>;

export function LoanFields({ name, principal, emiAmount, fees, interestRate, firstEmiDate, moreDetailsOpen, currencySymbol, currencyCode, currencyChoices, disabled, onName, onPrincipal, onEmiAmount, onFees, onInterestRate, onOpenDate, onToggleDetails }: LoanForm) {
  const { colors, fontStyle } = useAppTheme();
  const currency = { currencySymbol, currencyCode, disabled };
  return <>
    <AccountNameField label="Loan Name" value={name} disabled={disabled} onChange={onName} />
    <AccountMoneyField label="Loan Amount" value={principal} onChange={onPrincipal} {...currency} currencyChoices={currencyChoices} />
    <AccountMoneyField label="EMI Amount (Optional)" value={emiAmount} onChange={onEmiAmount} {...currency} />
    <Pressable accessibilityRole="button" accessibilityLabel="First EMI Date" accessibilityValue={{ text: firstEmiDate }}
      accessibilityState={{ disabled }} disabled={disabled} onPress={onOpenDate}
      style={({ pressed }) => [styles.row, (pressed || disabled) && styles.muted]}>
      <Svg accessible={false} width={20} height={20} viewBox="0 0 24 24">
        <Path d="M3 5 H21 V21 H3 Z M7 3 V7 M17 3 V7 M3 10 H21" fill="none" stroke={colors.textSecondary} strokeWidth={1.7} strokeLinejoin="round" />
      </Svg>
      <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>First EMI Date</Text>
      <Text style={[styles.value, typographyTokens.secondary, fontStyle('600'), { color: colors.textPrimary }]}>{firstEmiDate}</Text>
      <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
        <Path d="M4 7 L10 13 L16 7" fill="none" stroke={colors.textSecondary} strokeWidth={2} />
      </Svg>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="More Details" accessibilityState={{ expanded: moreDetailsOpen, disabled }}
      disabled={disabled} onPress={onToggleDetails} style={({ pressed }) => [styles.row, (pressed || disabled) && styles.muted]}>
      <Text style={[styles.label, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>More Details</Text>
      <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
        <Path d={moreDetailsOpen ? 'M4 13 L10 7 L16 13' : 'M4 7 L10 13 L16 7'} fill="none" stroke={colors.textSecondary} strokeWidth={2} />
      </Svg>
    </Pressable>
    {moreDetailsOpen && <>
      <AccountMoneyField label="Processing Fees (Optional)" value={fees} onChange={onFees} {...currency} />
      <View style={styles.field}>
        <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Interest Rate (%) (Optional)</Text>
        <View style={styles.row}>
          <TextInput accessibilityLabel="Interest Rate (%), optional" accessibilityState={{ disabled }} editable={!disabled}
            value={interestRate} onChangeText={onInterestRate} keyboardType="decimal-pad" placeholder="0"
            placeholderTextColor={colors.textSecondary}
            style={[styles.rateInput, typographyTokens.financialAmount, fontStyle('400'), { color: colors.textPrimary }]} />
          <Text accessible={false} style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>%</Text>
        </View>
      </View>
    </>}
  </>;
}

const styles = StyleSheet.create({
  row: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1, flexShrink: 1 },
  value: { flexShrink: 1, textAlign: 'right' },
  field: { gap: 0 },
  rateInput: { flex: 1, minWidth: 0, minHeight: 46, paddingHorizontal: 0, paddingVertical: 8 },
  muted: { opacity: 0.6 },
});
