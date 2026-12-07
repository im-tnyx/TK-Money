import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { spacing, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import { accountAddAction } from './account-entry-navigation';
import type { useAccountTab } from './use-account-tab';

export function AccountScreen({ onAdd, overview, message, preview, onRefresh, onTogglePreview, onOpenAccount }: ReturnType<typeof useAccountTab>) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const balance = [typographyTokens.displayBalance, financialFontStyle('700'), { color: colors.textPrimary }];
  const summaries = overview?.summaries ?? [{ currency: '', assets: null, liabilities: null, netWorth: null, total: 'Unavailable' }];
  return <ScreenScaffold profile="tab" toolbar={{ title: 'Account', rightAction: accountAddAction(onAdd) }}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
      {summaries.map(summary => <Card key={summary.currency || 'unavailable'} border="outline">
        <View style={styles.summary}>
          {summary.currency !== '' && <Text style={caption}>{summary.currency}</Text>}
          <View style={styles.summaryRow}>
            <View style={styles.column}>
              <Text style={caption}>Assets</Text>
              <Text style={amount}>{summary.assets ?? '\u2014'}</Text>
            </View>
            <View style={styles.column}>
              <Text style={caption}>Liabilities</Text>
              <Text style={[amount, { color: colors.destructive }]}>{summary.liabilities ?? '\u2014'}</Text>
            </View>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.surfaceBorder }]} />
          <Text style={caption}>Net Worth (Assets minus Liabilities)</Text>
          <Text style={balance}>{summary.netWorth ?? '\u2014'}</Text>
          {summary.currency !== '' && summary.netWorth === null && <Text style={caption}>Classification needs review. Signed balances are shown below.</Text>}
        </View>
      </Card>)}
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[heading, styles.headerLabel]}>Accounts</Text>
        <View style={styles.totals}>
          <Text style={caption}>Total balance</Text>
          {summaries.map(summary => <Text key={summary.currency || 'unavailable'} style={[amount, styles.right]}>{summary.total}</Text>)}
        </View>
      </View>
      {overview?.groups.map(group => <Card key={group.id} border="outline">
        <View style={[styles.header, styles.groupHeader]}>
          <Text accessibilityRole="header" style={[heading, styles.headerLabel]}>{group.label}</Text>
          <View style={styles.totals}>{group.totals.map(total => <Text key={total.currency} style={[amount, styles.right]}>{total.amount}</Text>)}</View>
        </View>
        {group.rows.map(row => <SelectionRow key={row.id} label={row.name} subtitle={row.currency}
          trailing={<Text style={[amount, styles.rowAmount]}>{row.amount}</Text>} accessibilityLabel={row.name + ", " + row.amount} separator onPress={() => onOpenAccount(row.id)} />)}
      </Card>)}
      {(!overview || overview.groups.length === 0) && <Card border="outline">
        <View style={styles.summary}>
          <Text style={heading}>{overview ? 'No active accounts' : 'Saved accounts unavailable'}</Text>
          <Text style={caption}>{overview ? 'Add an account when saving is available.' : 'Account balances will appear when storage is available.'}</Text>
        </View>
      </Card>}
      {onRefresh && <Button label="Refresh accounts" variant="outline" onPress={onRefresh} />}
      {onTogglePreview && <Button label={preview ? 'Hide sample accounts' : 'Preview sample accounts'} variant="outline" onPress={onTogglePreview} />}
    </ScrollView>
  </ScreenScaffold>;
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  summary: { padding: spacing.lg, gap: spacing.sm },
  summaryRow: { flexDirection: 'row', gap: spacing.md },
  column: { flex: 1, gap: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  headerLabel: { flex: 1 },
  groupHeader: { padding: spacing.lg },
  totals: { flexShrink: 1, alignItems: 'flex-end', gap: spacing.sm },
  right: { textAlign: 'right' },
  rowAmount: { flexShrink: 1, textAlign: 'right' },
});
