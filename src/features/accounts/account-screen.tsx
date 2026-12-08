import { ActivityIndicator, Animated, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { accountListTokens, layout, settingsRow, spacing, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import { accountAddAction } from './account-entry-navigation';
import type { AccountAmount, BalanceTone } from './account-overview';
import type { useAccountTab } from './use-account-tab';

export function AccountScreen({ onAdd, overview, message, footerNotice, preview, onRefresh, refreshLabel, onPullRefresh, refreshing, refreshIndicator, onScroll, onScrollBeginDrag, onScrollEndDrag, recovery, onEnableSynthetic, onTogglePreview, onOpenAccount }: ReturnType<typeof useAccountTab>) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const dividerColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const balance = [typographyTokens.financialAmount, financialFontStyle('700'), { color: colors.textPrimary }];
  const toneColor = (tone?: BalanceTone) => tone === 'positive' ? colors.transactionDeposit : tone === 'negative' ? colors.destructive : colors.textPrimary;
  const summaries = overview?.summaries ?? [{ currency: '', assets: null, liabilities: null, netWorth: null, total: 'Unavailable', totalTone: 'zero' as const }];
  const renderCreditColumns = (item: AccountAmount, labels: boolean) => <View>
    <View style={styles.creditColumns}>
      <View style={styles.creditColumn}>
        {labels && <Text style={[caption, styles.right]}>Balance Payable</Text>}
        <Text style={[amount, styles.right, { color: toneColor(item.creditColumns?.payable.tone) }]}>{item.creditColumns?.payable.amount ?? 'Unavailable'}</Text>
      </View>
      <View style={styles.creditColumn}>
        {labels && <Text style={[caption, styles.right]}>Outst. Balance</Text>}
        <Text style={[amount, styles.right, { color: toneColor(item.creditColumns?.outstanding.tone) }]}>{item.creditColumns?.outstanding.amount ?? 'Unavailable'}</Text>
      </View>
    </View>
    {!item.creditColumns && <Text style={[caption, styles.right]}>Net: {item.amount}</Text>}
  </View>;
  return <ScreenScaffold profile="tab" toolbar={{ title: 'Account', rightAction: accountAddAction(onAdd) }}
    scroll={{
      alwaysBounceVertical: !!onPullRefresh,
      onScroll, onScrollBeginDrag, onScrollEndDrag, scrollEventThrottle: 16,
      // Native gesture/inset handling only; the visible indicator is in flow.
      refreshControl: onPullRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onPullRefresh}
        tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" /> : undefined,
    }}>
    <Animated.View pointerEvents="none" accessibilityElementsHidden={!refreshing}
      importantForAccessibility={refreshing ? 'auto' : 'no-hide-descendants'}
      style={[styles.refreshRow, { height: refreshIndicator.height }]}>
      {refreshIndicator.visible && <Animated.View style={{ opacity: refreshIndicator.opacity }}>
        <ActivityIndicator size="small" color={colors.accent} accessibilityLabel="Refreshing accounts" />
      </Animated.View>}
    </Animated.View>
    <View style={styles.content}>
      {message !== null && <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>}
      {summaries.map(summary => <Card key={summary.currency || 'unavailable'} border="outline">
        <View style={styles.summaryRow}>
          <View style={styles.column}>
            <Text style={[caption, styles.center]}>Assets</Text>
            <Text style={[amount, styles.center, { color: colors.transactionDeposit }]}>{summary.assets ?? '\u2014'}</Text>
          </View>
          <View style={styles.column}>
            <Text style={[caption, styles.center]}>Liabilities</Text>
            <Text style={[amount, styles.center, { color: colors.destructive }]}>{summary.liabilities ?? '\u2014'}</Text>
          </View>
          <View style={styles.column}>
            <Text accessibilityLabel="Net Worth (Assets minus Liabilities)" style={[caption, styles.center]}>Total</Text>
            <Text style={[balance, styles.center]}>{summary.netWorth ?? '\u2014'}</Text>
          </View>
        </View>
        {summary.currency !== '' && summary.netWorth === null && <Text style={[caption, styles.summaryNotice]}>Classification needs review. Signed total: {summary.total}</Text>}
      </Card>)}
      {overview?.groups.map(group => <View key={group.id}>
        <View style={styles.listHeader}>
          <Text accessibilityRole="header" style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }, styles.headerLabel]}>{group.label}</Text>
          <View style={[styles.amountSlot, group.id === 'credit-card' && styles.creditSlot]}>
            {group.totals.map(total => <View key={total.currency}>
              {group.id === 'credit-card' ? renderCreditColumns(total, true) :
                <Text style={[amount, styles.right, { color: toneColor(total.tone) }]}>{total.amount}</Text>}
            </View>)}
          </View>
        </View>
        <Card border="outline">
          {group.rows.map((row, index) => <View key={row.id} style={index > 0 ? [styles.listDivider, { borderTopColor: dividerColor }] : undefined}>
            <SelectionRow label={row.name} density="account-list" separator={false} showChevron={false}
              trailing={<View style={[styles.amountSlot, group.id === 'credit-card' && styles.creditSlot]}>
                {group.id === 'credit-card' ? renderCreditColumns(row, false) :
                  <Text style={[amount, styles.right, { color: toneColor(row.tone) }]}>{row.amount}</Text>}
              </View>}
              accessibilityLabel={row.name + ', ' + (group.id !== 'credit-card' ? row.amount : row.creditColumns
                ? 'Balance Payable: ' + row.creditColumns.payable.amount + ', Outstanding Balance: ' + row.creditColumns.outstanding.amount
                : 'Balance Payable unavailable, Outstanding Balance unavailable, Net: ' + row.amount)}
              onPress={() => onOpenAccount(row.id)} />
          </View>)}
        </Card>
      </View>)}
      {(!overview || overview.groups.length === 0) && <Card border="outline">
        <View style={styles.summary}>
          <Text style={heading}>{overview ? 'No active accounts' : 'Saved accounts unavailable'}</Text>
          <Text style={caption}>{overview ? 'Add an account when saving is available.' : 'Account balances will appear when storage is available.'}</Text>
        </View>
      </Card>}
      {onRefresh && <Button label={refreshLabel} variant="outline" onPress={onRefresh} />}
      {recovery && <Card border="outline">
        <View style={styles.summary}>
          <Text style={heading}>Cash Save Recovery</Text>
          <Text style={caption}>{recovery.message}</Text>
          {recovery.blocked && <Text style={caption}>Finish or detach the current editor first.</Text>}
          <Button label="Check recovery" variant="outline" disabled={recovery.blocked} onPress={recovery.onInspect} />
          {recovery.onResume && <Button label="Resume pending Save" variant="outline" disabled={recovery.blocked} onPress={recovery.onResume} />}
          {recovery.onCancel && <Button label="Cancel pending Save" variant="outline" disabled={recovery.blocked} onPress={recovery.onCancel} />}
          {recovery.onAcknowledge && <Button label="Acknowledge saved account" variant="outline" disabled={recovery.blocked} onPress={recovery.onAcknowledge} />}
        </View>
      </Card>}
      {onEnableSynthetic && <Button label="Use synthetic Cash storage" variant="outline" onPress={onEnableSynthetic} />}
      {onTogglePreview && <Button label={preview ? 'Hide sample accounts' : 'Preview sample accounts'} variant="outline" onPress={onTogglePreview} />}
      {footerNotice !== null && <Text style={caption}>{footerNotice}</Text>}
    </View>
  </ScreenScaffold>;
}

const styles = StyleSheet.create({
  refreshRow: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  content: { gap: spacing.lg },
  summary: { padding: spacing.lg, gap: spacing.sm },
  summaryRow: { ...accountListTokens.header, paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  column: { flex: 1, minWidth: 0, alignItems: 'center', gap: settingsRow.compactLabelGap },
  center: { textAlign: 'center' },
  summaryNotice: { paddingHorizontal: layout.cardHorizontalPadding, paddingBottom: spacing.sm },
  listHeader: { ...accountListTokens.header, paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap },
  listDivider: { borderTopWidth: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  headerLabel: { flex: 1, minWidth: 0 },
  amountSlot: { flex: 1, minWidth: 0 },
  creditSlot: { flex: 2 },
  creditColumns: { flexDirection: 'row', gap: spacing.sm },
  creditColumn: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  right: { textAlign: 'right' },
});
