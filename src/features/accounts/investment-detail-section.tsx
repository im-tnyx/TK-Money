import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';
import type { InvestmentDetailModel } from './account-detail-model';

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.row}>
    <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <Text style={[styles.value, typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
  </View>;
}

/** Original verified terms only, no valuation or maturity simulation. */
export function InvestmentDetailSection({ investment }: { investment: InvestmentDetailModel }) {
  const { colors, fontStyle } = useAppTheme();
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  return <View style={styles.section}>
    <Text accessibilityRole="header" style={heading}>Investment Details</Text>
    <SummaryRow label="Recorded Position" value={investment.recordedPosition} />
    <SummaryRow label="Start Date" value={investment.startDate} />
    <SummaryRow label="Confirmed Position Date" value={investment.confirmedAsOf} />
    <SummaryRow label="Tenure" value={investment.tenure ?? 'Not entered'} />
    <Text style={caption}>Position confirmed on {investment.confirmedAsOf}. This is not a market valuation or acquisition cost. Start date and tenure are retained information only. No maturity date, return or funding transaction is inferred.</Text>
  </View>;
}
const styles = StyleSheet.create({
  section: { gap: accountFormTokens.rowGap },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.rowGap },
  label: { flex: 1 }, value: { flexShrink: 1, textAlign: 'right' },
});
