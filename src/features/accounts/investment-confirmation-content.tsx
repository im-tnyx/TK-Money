import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import type { Money } from '../../domain/money/money';
import type { InvestmentReviewState } from './application/investment-confirmation-interaction';

type Props = Readonly<{ state: InvestmentReviewState; disabled: boolean; format: (money: Money) => string; onConfirm: () => void }>;
const unavailable: Record<Extract<InvestmentReviewState, { phase: 'investment-unavailable' }>['reason'], string> = {
  'unsupported-model': 'This model is not supported by Basic Investment.',
  'before-start': 'The investment must already have started. A future planned investment is not a recorded position.',
  'stale-review': 'The current position cannot be reviewed. Check the form and try again.',
};
function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.row}>
    <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <Text style={[styles.value, typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
  </View>;
}
export function InvestmentConfirmationContent({ state, format }: Props) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const secondary = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  if (state.phase === 'investment-unavailable') return <>
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={body}>{unavailable[state.reason]}</Text>
    <Text style={secondary}>Cancel to edit the current terms. No account has been saved.</Text>
  </>;
  const { terms, effectiveDate } = state.review;
  return <>
    <Text style={[typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>{terms.name} ({terms.currency})</Text>
    <SummaryRow label="Recorded Position" value={format(terms.amount)} />
    <SummaryRow label="Start Date" value={terms.startDate} />
    <SummaryRow label="Opening Effective Date" value={effectiveDate} />
    <SummaryRow label="Tenure" value={terms.tenureMonths === null ? 'Not entered' : String(terms.tenureMonths) + ' months'} />
    <Text style={secondary}>Tenure and start date are retained information only. No maturity date or automatic return is calculated.</Text>
    <Text style={[typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>Confirm only if this is your existing recorded investment position in {terms.currency} on {effectiveDate}.</Text>
    <Text style={body}>{terms.amount.minorUnits === 0 ? 'Explicit zero means no recorded position and no opening entry.' : 'The exact amount is the recorded asset position, not an inferred market quote or acquisition cost.'}</Text>
    <Text style={secondary}>Confirm &amp; Save records an opening position only. No prior contribution, Bank funding, income, expense, profit or valuation is inferred. Cancel if the amount or date is unknown or incorrect.</Text>
  </>;
}
export function InvestmentConfirmationFooter({ state, disabled, onConfirm }: Props) {
  if (state.phase !== 'investment-review') return null;
  return <Button label="Confirm & Save" accessibilityHint="Affirm the exact recorded position and effective date before saving"
    variant="filled" size="lg" width="full" disabled={disabled} onPress={onConfirm} />;
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.rowGap },
  label: { flex: 1 }, value: { flexShrink: 1, textAlign: 'right' },
});
