import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { AccountMoneyField } from './account-form-fields';

export type CreditCardOpeningFieldsProps = Readonly<{
  currencyCode: CurrencyCode; currencySymbol: string; moneyInputKey: string;
  debt: string; rejected: boolean; confirmed: boolean; disabled: boolean; canConfirm: boolean;
  onDebt: (value: string) => void; onConfirm: () => void;
}>;

/** Optional isolated V6 form section. Same amount field, typography and pill
 * Button as other account editors. No balance math or persistence here. */
export function CreditCardOpeningFields({ currencyCode, currencySymbol, moneyInputKey, debt, rejected,
    confirmed, disabled, canConfirm, onDebt, onConfirm }: CreditCardOpeningFieldsProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.section}>
    <AccountMoneyField label="Opening Debt" currencyCode={currencyCode} currencySymbol={currencySymbol}
      moneyInputKey={moneyInputKey} value={debt} disabled={disabled} onChange={onDebt} />
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>
      Enter the actual total outstanding debt, or enter 0 if none. Blank is not zero. Debt is not calculated from the limits.
    </Text>
    {rejected && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[typographyTokens.caption, fontStyle('400'), { color: colors.destructive }]}>
      Amount rejected. Correct the opening debt before confirming.
    </Text>}
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>
      Confirm that the available limit and opening debt are manually observed values.
    </Text>
    <Button label={confirmed ? 'Opening Details Confirmed' : 'Confirm Opening Details'}
      variant="outline" disabled={disabled || !canConfirm || confirmed} onPress={onConfirm} />
    {confirmed && <Text accessibilityLiveRegion="polite"
      style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>
      Confirmed for this form. Editing the details requires confirmation again.
    </Text>}
  </View>;
}

const styles = StyleSheet.create({ section: { gap: accountFormTokens.rowGap } });
