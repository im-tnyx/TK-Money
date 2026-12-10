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
import type { AccountDetailModel } from './account-detail-model';
import { formatCalendarDate } from './calendar-date-draft';
import { buildPostedMovementMonths, type PostedMovementMonth } from './account-monthly-history';

type DetailGroup = 'information' | 'position';
const monthPageSize = 12;
const monthPreviewCount = 3;

function Rule() {
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  return <View accessible={false} style={[styles.divider, { backgroundColor: colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole] }]} />;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.row}>
    <Text style={[styles.label, typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
    <Text style={[styles.value, typographyTokens.body, financialFontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
  </View>;
}

function Metric({ label, value, large = false, end = false }: { label: string; value: string; large?: boolean; end?: boolean }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const alignment = end ? styles.metricEndText : styles.metricStartText;
  return <View style={[styles.metric, large && styles.balanceMetric, end && styles.end]}>
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }, alignment]}>{label}</Text>
    <Text style={[large ? typographyTokens.compactBalance : typographyTokens.financialAmount,
      financialFontStyle(large ? '700' : '600'), { color: colors.textPrimary }, alignment]}>{value}</Text>
  </View>;
}

function DetailAccordion({ label, subtitle, expanded, onPress, children }: {
  label: string; subtitle: string; expanded: boolean; onPress: () => void; children: ReactNode;
}) {
  const { colors, fontStyle } = useAppTheme();
  return <Card border="outline">
    <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + subtitle} accessibilityState={{ expanded }}
      onPress={onPress} style={styles.disclosureHeader}>
      <MaterialSymbol name={expanded ? 'arrow_drop_down' : 'arrow_right'} size={accountFormTokens.paymentMode.disclosureIconSize}
        color={colors.textPrimary} presentation="tight-disclosure" />
      <View style={styles.label}>
        <Text style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
    </Pressable>
    {expanded && <View style={styles.accordionBody}><Rule />{children}</View>}
  </Card>;
}

function MonthlyCard({ month, verified }: { month: PostedMovementMonth; verified: boolean }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const openingOnly = verified && month.posted.every(row => row.label === 'Recorded Opening Position');
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  return <Card border="outline">
    <View style={[styles.row, styles.monthHeader]}>
      <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }, styles.label]}>{month.label}</Text>
      <Text style={[caption, styles.value]}>{openingOnly ? 'Recorded Position' : 'Recorded movements'}</Text>
    </View>
    <Rule />
    {month.posted.map((row, index) => <SelectionRow key={row.id} label={row.label} subtitle={row.subtitle + ' · ' + row.date}
      density="history" separator={index > 0} showChevron={false}
      leading={<View accessible={false} style={[styles.leading, { backgroundColor: colors.surfaceBorder }]}>
        <MaterialTabIcon name="more_horiz" weight={300} size={transactionHistoryTokens.leading.iconSize} color={colors.textSecondary} />
      </View>}
      trailing={<View style={styles.trailing}>
        <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), styles.value,
          { color: row.direction === 'withdraw' ? colors.destructive : colors.transactionDeposit }]}>{row.amount}</Text>
        <Text accessibilityLabel={'Recorded time: ' + row.time} style={[caption, styles.value]}>{row.time}</Text>
      </View>} />)}
    <View accessible={false} pointerEvents="none" style={styles.monthBottomSpace} />
  </Card>;
}

/** Original verified terms and existing read movements only. No valuation, maturity
 * simulation, scheduled contributions, or financial mutation. */
export function InvestmentDetailSection({ model, reduceMotion, message, notice, onRetry }: {
  model: AccountDetailModel; reduceMotion: boolean; message: string; notice?: string | null; onRetry?: () => void;
}) {
  const { colors, fontStyle } = useAppTheme();
  const [sheet, setSheet] = useState<'details' | 'history' | null>(null);
  const [expanded, setExpanded] = useState<DetailGroup | null>(null);
  const [page, setPage] = useState(0);
  const investment = model.investment;
  const months = [...buildPostedMovementMonths(model.days)].reverse();
  const preview = months.slice(0, monthPreviewCount);
  const pageCount = Math.max(1, Math.ceil(months.length / monthPageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const toggle = (group: DetailGroup) => {
    if (!reduceMotion) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded(current => current === group ? null : group);
  };
  const open = (kind: 'details' | 'history') => { setExpanded(null); setPage(0); setSheet(kind); };
  const close = () => { setSheet(null); setExpanded(null); setPage(0); };
  return <>
    {investment ? <>
      <Card border="outline">
        <View style={styles.summaryContent}>
          <Metric label="Recorded Position" value={investment.recordedPosition} large />
          <Rule />
          <View style={styles.metricRow}>
            <Metric label="Start Date" value={formatCalendarDate(investment.startDate)} />
            <Metric label="Tenure" value={investment.tenure ?? 'Not entered'} end />
          </View>
          <View style={styles.row}>
            <View style={styles.metric}>
              <Text style={caption}>Confirmed Position</Text>
              <Text style={[typographyTokens.secondary, fontStyle('600'), { color: colors.textPrimary }]}>{formatCalendarDate(investment.confirmedAsOf)}</Text>
            </View>
            <Button label="Investment Details" variant="ghost" size="xs" iconPosition="end"
              icon={({ color, size }) => <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} color={color} size={size} />}
              onPress={() => open('details')} />
          </View>
        </View>
      </Card>
      <Text style={caption}>Position confirmed on {investment.confirmedAsOf}. This is not a market valuation or acquisition cost.</Text>
    </> : <Card border="outline">
      <View style={styles.summaryContent}>
        <Metric label="Balance" value={model.balance} large />
        <Text style={heading}>Investment details unavailable</Text>
        <Text style={caption}>Verified investment terms and confirmation are required to show the recorded position details.</Text>
      </View>
    </Card>}
    <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
    {notice && <Text accessibilityLiveRegion="polite" style={caption}>{notice}</Text>}
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[heading, styles.label]}>Investment &amp; Transactions</Text>
      <Button label="View All" variant="ghost" size="xs" disabled={!months.length} onPress={() => open('history')} />
    </View>
    {preview.length ? preview.map(month => <MonthlyCard key={month.month} month={month} verified={investment !== undefined} />)
      : <Card border="outline"><View style={styles.accordionBody}><Text style={heading}>No transactions</Text>
        <Text style={caption}>Posted movements for this account will appear here.</Text></View></Card>}
    <BottomSheet visible={sheet !== null} contentMounted={sheet !== null}
      title={sheet === 'history' ? 'Investment & Transactions' : 'Investment Details'} backdropLabel="Close investment details"
      dismissAccessibilityLabel="Close" onDismiss={close} reduceMotion={reduceMotion}>
      {sheet === 'details' && investment && <>
        <DetailAccordion label="Investment Information" subtitle="Position, currency and start date"
          expanded={expanded === 'information'} onPress={() => toggle('information')}>
          <SummaryRow label="Recorded Position" value={investment.recordedPosition} />
          <SummaryRow label="Currency" value={model.currency} />
          <SummaryRow label="Start Date" value={formatCalendarDate(investment.startDate)} />
          <SummaryRow label="Tenure" value={investment.tenure ?? 'Not entered'} />
        </DetailAccordion>
        <DetailAccordion label="Position Information" subtitle="Confirmation and valuation status"
          expanded={expanded === 'position'} onPress={() => toggle('position')}>
          <SummaryRow label="Confirmed Date" value={formatCalendarDate(investment.confirmedAsOf)} />
          <SummaryRow label="Market Valuation" value="Not available" />
          <SummaryRow label="Returns" value="Not available" />
          <SummaryRow label="Maturity" value="Not calculated" />
          <Text style={caption}>Start date and tenure are retained information only. No maturity date, return or funding transaction is inferred.</Text>
        </DetailAccordion>
        <Text style={caption}>Recorded position only. This is not a market valuation or acquisition cost.</Text>
      </>}
      {sheet === 'history' && <>
        <Text style={caption}>Recorded movements only. An opening position is not a contribution or profit.</Text>
        {months.slice(currentPage * monthPageSize, (currentPage + 1) * monthPageSize).map(month =>
          <MonthlyCard key={month.month} month={month} verified={investment !== undefined} />)}
        {pageCount > 1 && <View style={styles.row}>
          <Button label="Previous" variant="outline" size="sm" disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} />
          <Text style={caption}>{'Page ' + (currentPage + 1) + ' of ' + pageCount}</Text>
          <Button label="Next" variant="outline" size="sm" disabled={currentPage + 1 >= pageCount} onPress={() => setPage(currentPage + 1)} />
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
  balanceMetric: { flex: 0 },
  metricStartText: { textAlign: I18nManager.isRTL ? 'right' : 'left' },
  metricEndText: { textAlign: I18nManager.isRTL ? 'left' : 'right' },
  end: { alignItems: 'flex-end' },
  label: { flex: 1, minWidth: 0 },
  value: { flexShrink: 1, textAlign: 'right' },
  divider: { height: StyleSheet.hairlineWidth },
  monthHeader: { ...transactionHistoryTokens.header },
  monthBottomSpace: { height: transactionHistoryTokens.cardBottomPadding },
  disclosureHeader: { minHeight: accountFormTokens.touchSize, paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.sm,
    flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap },
  accordionBody: { paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.sm, gap: spacing.sm },
  leading: { width: transactionHistoryTokens.leading.size, height: transactionHistoryTokens.leading.size,
    borderRadius: transactionHistoryTokens.leading.radius, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  trailing: { flexShrink: 1, minWidth: 0, alignItems: 'flex-end' },
});
