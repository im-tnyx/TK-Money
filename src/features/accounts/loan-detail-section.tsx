import { useState, type ReactNode } from 'react';
import { I18nManager, LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { accountFormTokens, layout, radius, spacing, transactionHistoryTokens, typographyTokens } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { SelectionRow } from '../../shared/ui/selection-row';
import type { AccountDetailModel, LoanDetailModel } from './account-detail-model';
import { formatCalendarDate } from './calendar-date-draft';
import { buildLoanMonthlyCards, previewLoanMonthlyCards, type LoanMonthCard, type LoanMonthMovement } from './loan-monthly-presentation';

type DetailGroup = 'information' | 'statement' | 'charges';
type ScheduleItem = LoanDetailModel['schedule'][number];
const monthPageSize = 12;

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.row}>
    <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <Text style={[styles.value, typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
  </View>;
}

function Metric({ label, value, large = false, align = 'start' }: { label: string; value: string; large?: boolean; align?: 'start' | 'center' | 'end' }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const textAlignment = align === 'center' ? styles.center : align === 'end' ? styles.metricEndText : styles.metricStartText;
  return <View style={[styles.metric, align === 'center' && styles.metricCenter, align === 'end' && styles.end]}>
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }, textAlignment]}>{label}</Text>
    <Text style={[large ? typographyTokens.compactBalance : typographyTokens.financialAmount,
      financialFontStyle(large ? '700' : '600'), { color: colors.textPrimary }, textAlignment]}>{value}</Text>
  </View>;
}

function Rule() {
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  return <View accessible={false} style={[styles.divider, { backgroundColor: colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole] }]} />;
}

function DisclosureHeader({ label, subtitle, expanded, onPress }: { label: string; subtitle?: string; expanded: boolean; onPress: () => void }) {
  const { colors, fontStyle } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={[label, subtitle].filter(Boolean).join(', ')}
    accessibilityState={{ expanded }} onPress={onPress} style={styles.disclosureHeader}>
    <MaterialSymbol name={expanded ? 'arrow_drop_down' : 'arrow_right'} size={accountFormTokens.paymentMode.disclosureIconSize}
      color={colors.textPrimary} presentation="tight-disclosure" />
    <View style={styles.label}>
      <Text style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
      {subtitle && <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{subtitle}</Text>}
    </View>
  </Pressable>;
}

function DetailAccordion({ label, subtitle, expanded, onPress, children }: {
  label: string; subtitle: string; expanded: boolean; onPress: () => void; children: ReactNode;
}) {
  return <Card border="outline">
    <DisclosureHeader label={label} subtitle={subtitle} expanded={expanded} onPress={onPress} />
    {expanded && <View style={styles.accordionBody}><Rule />{children}</View>}
  </Card>;
}

function ScheduleRow({ item, total, separator = false }: { item: ScheduleItem; total: string; separator?: boolean }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <SelectionRow label="EMI" subtitle={'EMI ' + item.installment + ' of ' + total +
      (item.throughConfirmation ? ' · Through confirmation' : ' · Scheduled')}
    density="history" separator={separator} showChevron={false}
    leading={<View accessible={false} style={[styles.leading, { backgroundColor: colors.surfaceBorder }]}>
      <MaterialSymbol name="calendar_month" weight={200} size={transactionHistoryTokens.leading.iconSize} color={colors.textSecondary} />
    </View>}
    trailing={<View style={styles.trailing}>
      <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }, styles.right]}>{item.payment}</Text>
      <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }, styles.right]}>{item.date}</Text>
    </View>} />;
}

function PostedRow({ row, separator }: { row: LoanMonthMovement; separator: boolean }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <SelectionRow label={row.label} subtitle={row.subtitle + ' · ' + row.date} density="history" showChevron={false} separator={separator}
    leading={<View accessible={false} style={[styles.leading, { backgroundColor: colors.surfaceBorder }]}>
      <MaterialTabIcon name="more_horiz" weight={300} size={transactionHistoryTokens.leading.iconSize} color={colors.textSecondary} />
    </View>}
    trailing={<View style={styles.trailing}>
      <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), styles.right,
        { color: row.direction === 'withdraw' ? colors.destructive : colors.transactionDeposit }]}>{row.amount}</Text>
      <Text accessibilityLabel={'Recorded time: ' + row.time} style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }, styles.right]}>{row.time}</Text>
    </View>} />;
}

function MonthlyCard({ month, total }: { month: LoanMonthCard; total: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const scheduled = month.scheduled.length === 1 ? month.scheduled[0] : undefined;
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  return <Card border="outline">
    <View style={[styles.row, styles.monthHeader]}>
      <View style={styles.label}>
        <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>{month.label}</Text>
        <Text style={caption}>{scheduled ? 'EMI ' + scheduled.installment + ' of ' + total : 'Recorded movements'}</Text>
      </View>
      {scheduled && <View style={styles.trailing}>
        <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }, styles.right]}>{scheduled.payment}</Text>
        <Text style={[caption, styles.right]}>{scheduled.throughConfirmation ? 'At confirmation' : 'Scheduled EMI'}</Text>
      </View>}
    </View>
    <Rule />
    {month.scheduled.map((item, index) => <ScheduleRow key={'schedule-' + item.installment} item={item} total={total} separator={index > 0} />)}
    {month.posted.map((row, index) => <PostedRow key={'posted-' + row.id} row={row} separator={month.scheduled.length > 0 || index > 0} />)}
    <View accessible={false} pointerEvents="none" style={styles.monthBottomSpace} />
  </Card>;
}

/** Read-only opening snapshot and calculated schedule. Local state controls presentation only. */
export function LoanDetailSection({ model, reduceMotion, message, notice, onRetry }: {
  model: AccountDetailModel; reduceMotion: boolean; message: string; notice?: string | null; onRetry?: () => void;
}) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const [sheet, setSheet] = useState<'details' | 'schedule' | null>(null);
  const [expanded, setExpanded] = useState<DetailGroup | null>(null);
  const [page, setPage] = useState(0);
  const loan = model.loan;
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const months = buildLoanMonthlyCards(loan?.schedule ?? [], model.days);
  const preview = previewLoanMonthlyCards(months);
  const pageCount = Math.max(1, Math.ceil(months.length / monthPageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const total = loan?.totalInstallments ?? '';
  const animate = () => { if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); };
  const toggle = (group: DetailGroup) => { animate(); setExpanded(current => current === group ? null : group); };
  const open = (kind: 'details' | 'schedule') => { setExpanded(null); setPage(0); setSheet(kind); };
  const close = () => { setSheet(null); setExpanded(null); setPage(0); };
  return <>
    {loan ? <>
      <Card border="outline">
        <View style={styles.summaryContent}>
          <View style={styles.metricRow}>
            <Metric label="Outstanding" value={loan.outstandingPrincipal} large />
            <Metric label="Loan Amount" value={loan.originalPrincipal} align="end" />
          </View>
          <View accessible accessibilityRole="progressbar" accessibilityLabel="Principal reduction at confirmation"
            accessibilityValue={{ min: 0, max: 100, now: loan.principalProgress * 100, text: loan.principalReduction }}
            style={[styles.track, { backgroundColor: colors.surfaceBorder }]}>
            <View style={[styles.fill, { width: `${loan.principalProgress * 100}%` as const, backgroundColor: colors.loanPrincipalProgress }]} />
          </View>
          <View style={styles.row}>
            <Text style={[caption, styles.label]}>Principal reduction</Text>
            <Text style={[caption, { color: colors.loanPrincipalProgress }]}>{loan.principalReduction}</Text>
          </View>
          <Rule />
          <View style={styles.metricRow}>
            <Metric label="EMI Amount" value={loan.emiAmount} />
            <Metric label="Interest" value={loan.annualRate} align="center" />
            <Metric label="Remaining EMIs" value={loan.remainingInstallments + ' / ' + loan.totalInstallments} align="end" />
          </View>
          <View style={styles.row}>
            <View style={styles.nextEmi}>
              <Text style={caption} accessibilityLabel="Next scheduled EMI at confirmation">Next Scheduled EMI</Text>
              <Text style={[typographyTokens.secondary, fontStyle('600'), { color: colors.textPrimary }]}>{loan.nextScheduled ? formatCalendarDate(loan.nextScheduled.date) : 'None'}</Text>
              {loan.nextScheduled?.paymentDiffersFromEmi && <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }]}>{loan.nextScheduled.payment}</Text>}
            </View>
            <Button label="Loan Details" variant="ghost" size="xs" iconPosition="end"
              icon={({ color, size }) => <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} color={color} size={size} />}
              onPress={() => open('details')} />
          </View>
        </View>
      </Card>
      <Text style={caption}>Confirmed through {loan.confirmedAsOf}. Schedule assumes installments through that date were paid as agreed; it is not payment history or a lender payoff quote.</Text>

    </> : <Card border="outline">
      <View style={styles.summaryContent}><Text style={heading}>Loan details unavailable</Text>
        <Text style={caption}>Verified loan terms and confirmation are required to show the principal and EMI schedule.</Text>
      </View>
    </Card>}
    <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
    {notice && <Text accessibilityLiveRegion="polite" style={caption}>{notice}</Text>}
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[heading, styles.label]}>EMI &amp; Transactions</Text>
      <Button label="View All" size="xs" variant="ghost" disabled={!months.length} onPress={() => open('schedule')} />
    </View>
    {preview.length ? preview.map(month => <MonthlyCard key={month.month} month={month} total={total} />)
      : <Card border="outline"><View style={styles.accordionBody}><Text style={caption}>No remaining scheduled installments or recorded movements to preview.</Text></View></Card>}
      <BottomSheet visible={sheet !== null} contentMounted={sheet !== null}
        title={sheet === 'schedule' ? 'EMI & Transactions' : 'Loan Details'} backdropLabel="Close loan details"
        dismissAccessibilityLabel="Close" onDismiss={close} reduceMotion={reduceMotion}>
        {sheet === 'details' && loan && <>
          <DetailAccordion label="Loan Information" subtitle="Principal, interest rate, dates" expanded={expanded === 'information'} onPress={() => toggle('information')}>
            <SummaryRow label="Original Principal" value={loan.originalPrincipal} />
            <SummaryRow label="Recorded Outstanding Principal" value={loan.outstandingPrincipal} />
            <SummaryRow label="Fixed Annual Interest Rate" value={loan.annualRate} />
            <SummaryRow label="EMI Amount" value={loan.emiAmount} />
            <SummaryRow label="Loan Start Date" value={loan.startDate} />
            <SummaryRow label="First EMI Date" value={loan.firstEmiDate} />
          </DetailAccordion>
          <DetailAccordion label="Schedule Statement" subtitle={loan.scheduledInstallments + ' scheduled · ' + loan.remainingInstallments + ' remaining'}
            expanded={expanded === 'statement'} onPress={() => toggle('statement')}>
            <Text style={caption}>Confirmed Schedule Statement. Fixed monthly reducing balance, assuming installments through {loan.confirmedAsOf} were paid as scheduled.</Text>
            <SummaryRow label="Total Installments" value={loan.totalInstallments} />
            <SummaryRow label="Scheduled Installments" value={loan.scheduledInstallments} />
            <SummaryRow label="Scheduled Principal" value={loan.scheduledPrincipal} />
            <SummaryRow label="Scheduled Interest" value={loan.scheduledInterest} />
            <SummaryRow label="Scheduled Payments" value={loan.scheduledPayments} />
            <SummaryRow label="Remaining Installments at Confirmation" value={loan.remainingInstallments} />
            <SummaryRow label="Next Scheduled Date at Confirmation" value={loan.nextScheduled?.date ?? 'None'} />
            {loan.nextScheduled && <SummaryRow label="Next Scheduled Payment at Confirmation" value={loan.nextScheduled.payment} />}
            <SummaryRow label="Final Scheduled Date" value={loan.finalScheduledDate} />
          </DetailAccordion>
          <DetailAccordion label="Fees & Charges" subtitle="Entered charges are separate" expanded={expanded === 'charges'} onPress={() => toggle('charges')}>
            <SummaryRow label="Processing Fees (entered)" value={loan.fees ?? 'Not entered'} />
            <SummaryRow label="Other Charges (entered)" value={loan.otherCharges ?? 'Not entered'} />
          </DetailAccordion>
          <Text style={caption}>Confirmed through {loan.confirmedAsOf}. No later installments are automatically paid or posted.</Text>
        </>}
        {sheet === 'schedule' && <>
          <Text style={caption}>Calculated installments and recorded movements share a month, not a payment total. Through confirmation is an attested schedule assumption, not a posted payment.</Text>
          {months.slice(currentPage * monthPageSize, (currentPage + 1) * monthPageSize).map(month =>
            <MonthlyCard key={month.month} month={month} total={total} />)}
          {pageCount > 1 && <View style={styles.row}>
            <Button label="Previous" size="sm" variant="outline" disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} />
            <Text style={caption}>{'Page ' + (currentPage + 1) + ' of ' + pageCount}</Text>
            <Button label="Next" size="sm" variant="outline" disabled={currentPage + 1 >= pageCount} onPress={() => setPage(currentPage + 1)} />
          </View>}
        </>}
      </BottomSheet>
    {onRetry && <Button label="Retry history" variant="outline" onPress={onRetry} />}
  </>;
}

const styles = StyleSheet.create({
  summaryContent: { paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: accountFormTokens.rowGap },
  metricRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  metric: { flex: 1, minWidth: 0, gap: transactionHistoryTokens.summary.labelGap },
  metricCenter: { alignItems: 'center' },
  center: { textAlign: 'center' },
  metricStartText: { textAlign: I18nManager.isRTL ? 'right' : 'left' },
  metricEndText: { textAlign: I18nManager.isRTL ? 'left' : 'right' },
  end: { alignItems: 'flex-end' },
  nextEmi: { flex: 1, minWidth: 0, gap: transactionHistoryTokens.summary.labelGap },
  label: { flex: 1, minWidth: 0 },
  value: { flexShrink: 1, textAlign: 'right' },
  right: { textAlign: 'right' },
  divider: { height: StyleSheet.hairlineWidth },
  monthHeader: { ...transactionHistoryTokens.header },
  monthBottomSpace: { height: transactionHistoryTokens.cardBottomPadding },
  track: { height: transactionHistoryTokens.accountCard.trackHeight, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  disclosureHeader: { minHeight: accountFormTokens.touchSize, paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap },
  accordionBody: { paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.sm, gap: spacing.sm },
  leading: { width: transactionHistoryTokens.leading.size, height: transactionHistoryTokens.leading.size,
    borderRadius: transactionHistoryTokens.leading.radius, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  trailing: { flexShrink: 1, minWidth: 0, alignItems: 'flex-end' },
});
