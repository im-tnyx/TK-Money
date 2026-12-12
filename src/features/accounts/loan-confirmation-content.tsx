import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import type { Money } from '../../domain/money/money';
import type { LoanReviewState } from './application/loan-confirmation-interaction';

type Props = Readonly<{ state: LoanReviewState; disabled: boolean; format: (money: Money) => string;
  onChoose: () => void; onConfirm: () => void }>;

const unavailable: Record<Extract<LoanReviewState, { phase: 'unavailable' }>['reason'], string> = {
  'unsupported-model': 'This interest method is not supported by Basic Loan.',
  'missing-terms': 'Enter the EMI amount and annual interest rate. Use zero only if the rate is actually zero.',
  'nonpositive-amount': 'Loan amount and EMI must be greater than zero.',
  'rate-precision-limit': 'The entered interest rate exceeds the supported calculation precision.',
  'unsupported-first-period': 'Basic Loan requires the first EMI one calendar month after the start date, clamped to the last day if needed.',
  'non-amortizing-emi': 'The EMI must be greater than the calculated interest for the loan to reduce.',
  'numeric-range': 'The calculated amounts exceed the supported range.',
  'date-range': 'The schedule exceeds the supported calendar range.',
  'installment-limit': 'The schedule exceeds the supported 600 installments.',
  'before-start': 'The loan must already have started.',
  'stale-review': 'The current terms cannot be reviewed. Check the form and try again.',
};

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.row}>
    <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <Text style={[styles.value, typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
  </View>;
}

export function LoanConfirmationContent({ state, format }: Props) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const secondary = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  if (state.phase === 'model') return <>
    <Text style={[typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>Fixed-rate reducing balance</Text>
    <Text style={body}>Basic Loan uses a fixed nominal annual interest rate, monthly reducing principal and full monthly EMI periods. Interest is rounded to the currency's minor unit each month.</Text>
    <Text style={secondary}>Continue only if this matches your loan agreement. Flat rate, floating rate, irregular periods, missed or changed payments and advanced charges need a different setup. No account is created by reviewing.</Text>
  </>;
  if (state.phase === 'unavailable') return <>
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={body}>{unavailable[state.reason]}</Text>
    <Text style={secondary}>Cancel to edit your terms. No outstanding balance has been assumed or saved.</Text>
  </>;
  const { terms, statement } = state.review;
  return <>
    <Text style={[typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>{terms.name} ({terms.currency})</Text>
    <Text style={secondary}>Scheduled estimate through {statement.asOf}, assuming all scheduled installments were paid on time.</Text>
    <SummaryRow label="Loan Amount" value={format(statement.originalPrincipal)} />
    <SummaryRow label="Loan Start Date" value={statement.startDate} />
    <SummaryRow label="First EMI Date" value={statement.firstEmiDate} />
    <SummaryRow label="Fixed Annual Interest Rate" value={statement.annualRateText + '%'} />
    <SummaryRow label="EMI Amount" value={format(statement.emiAmount)} />
    <SummaryRow label="Scheduled Installments" value={String(statement.installmentsThroughDate.length)} />
    <SummaryRow label="Scheduled Principal" value={format(statement.scheduledPrincipalThroughDate)} />
    <SummaryRow label="Scheduled Interest" value={format(statement.scheduledInterestThroughDate)} />
    <SummaryRow label="Scheduled Payments" value={format(statement.scheduledPaymentThroughDate)} />
    <SummaryRow label="Calculated Remaining Principal" value={format(statement.projectedRemainingPrincipal)} />
    <SummaryRow label="Processing Fees (entered)" value={terms.fees === null ? 'Not entered' : format(terms.fees)} />
    <SummaryRow label="Other Charges (entered)" value={terms.otherCharges === null ? 'Not entered' : format(terms.otherCharges)} />
    <Text style={secondary}>Entered charges are separate information, not added to the opening principal or treated as paid expenses.</Text>
    <Text style={[typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>Confirm only if all of the following are true:</Text>
    <Text style={body}>The loan was disbursed. The original amount is the actual financed principal. The fixed monthly reducing model and unchanged terms match the agreement. All installments scheduled through {statement.asOf} were paid in full as scheduled. No other principal movements or EMI-inclusive charges change this calculation.</Text>
    <Text style={secondary}>Confirm &amp; Save records this user-confirmed opening principal, not past Bank or Expense transactions. This is not a lender payoff quote. Cancel if any statement is unknown or incorrect.</Text>
  </>;
}

export function LoanConfirmationFooter({ state, disabled, onChoose, onConfirm }: Props) {
  if (state.phase === 'unavailable') return null;
  return <Button label={state.phase === 'model' ? 'Review Fixed-rate Loan' : 'Confirm & Save'}
    accessibilityHint={state.phase === 'model' ? 'Select the fixed monthly reducing balance model and calculate a preview' : 'Affirm the statements above and save the calculated opening principal'}
    variant="filled" size="lg" width="full" disabled={disabled} onPress={state.phase === 'model' ? onChoose : onConfirm} />;
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.rowGap },
  label: { flex: 1 }, value: { flexShrink: 1, textAlign: 'right' },
});
