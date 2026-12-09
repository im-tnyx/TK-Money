import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import type { LoanDetailModel } from './account-detail-model';

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.row}>
    <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <Text style={[styles.value, typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
  </View>;
}

/** Render only the verified opening snapshot; never imply current payments. */
export function LoanDetailSection({ loan }: { loan: LoanDetailModel }) {
  const { colors, fontStyle } = useAppTheme();
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={heading}>Loan Details</Text>
    <SummaryRow label="Original Principal" value={loan.originalPrincipal} />
    <SummaryRow label="Recorded Outstanding Principal" value={loan.outstandingPrincipal} />
    <SummaryRow label="Loan Start Date" value={loan.startDate} />
    <SummaryRow label="First EMI Date" value={loan.firstEmiDate} />
    <SummaryRow label="Fixed Annual Interest Rate" value={loan.annualRate} />
    <SummaryRow label="EMI Amount" value={loan.emiAmount} />
    <SummaryRow label="Processing Fees (entered)" value={loan.fees ?? 'Not entered'} />
    <SummaryRow label="Other Charges (entered)" value={loan.otherCharges ?? 'Not entered'} />
    <Text accessibilityRole="header" style={heading}>Confirmed Schedule Statement</Text>
    <Text style={caption}>Confirmed through {loan.confirmedAsOf}. Fixed monthly reducing balance, assuming installments through that date were paid as scheduled.</Text>
    <SummaryRow label="Scheduled Installments" value={loan.scheduledInstallments} />
    <SummaryRow label="Scheduled Principal" value={loan.scheduledPrincipal} />
    <SummaryRow label="Scheduled Interest" value={loan.scheduledInterest} />
    <SummaryRow label="Scheduled Payments" value={loan.scheduledPayments} />
    <SummaryRow label="Remaining Installments at Confirmation" value={loan.remainingInstallments} />
    <SummaryRow label="Next Scheduled Date at Confirmation" value={loan.nextScheduled?.date ?? 'None'} />
    {loan.nextScheduled && <SummaryRow label="Next Scheduled Payment at Confirmation" value={loan.nextScheduled.payment} />}
    <SummaryRow label="Final Scheduled Date" value={loan.finalScheduledDate} />
    <Text style={caption}>This statement is not payment history or a lender payoff quote. Entered charges are separate. No later installments are automatically paid or posted.</Text>
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: accountFormTokens.rowGap },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.rowGap },
  label: { flex: 1 }, value: { flexShrink: 1, textAlign: 'right' },
});
