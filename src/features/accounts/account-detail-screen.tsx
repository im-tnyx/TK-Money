import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { radius, spacing, transactionHistoryTokens, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import type { useAccountDetail } from './use-account-detail';

export function AccountDetailScreen({ model, paymentModes, message, onRetry, onBack }: ReturnType<typeof useAccountDetail>) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const dividerColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const amount = [typographyTokens.financialAmount, financialFontStyle('600'), { color: colors.textPrimary }];
  const balance = [typographyTokens.financialAmount, financialFontStyle('700'), { color: colors.textPrimary }];
  return <ScreenScaffold profile="detail" toolbar={{ title: model?.name ?? 'Account', onBack }}>
    <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
    <Card border="outline">
      <View style={[styles.summary, styles.columns]}>
        <View style={styles.summaryColumn}>
          <Text style={[caption, styles.center]}>Deposit</Text>
          <Text style={[amount, styles.center, { color: colors.transactionDeposit }]}>{model?.deposit ?? '\u2014'}</Text>
        </View>
        <View style={styles.summaryColumn}>
          <Text style={[caption, styles.center]}>Withdraw</Text>
          <Text style={[amount, styles.center, { color: colors.destructive }]}>{model?.withdraw ?? '\u2014'}</Text>
        </View>
        <View style={styles.summaryColumn}>
          <Text style={[caption, styles.center]}>Total Balance</Text>
          <Text style={[balance, styles.center]}>{model?.balance ?? '\u2014'}</Text>
        </View>
      </View>
    </Card>
    {paymentModes !== null && <>
      <Text accessibilityRole="header" style={heading}>Linked Payment Modes</Text>
      <Card border="outline">
        {paymentModes.length === 0 && <SelectionRow label="No linked payment modes" showChevron={false} />}
        {paymentModes.map(mode => <SelectionRow key={mode.id} label={mode.name} subtitle={mode.label} showChevron={false} />)}
      </Card>
    </>}
    <Text accessibilityRole="header" style={heading}>Transaction History</Text>
    {model?.days.map(day => <Card key={day.date} border="outline">
      <View style={[styles.columns, styles.dayHeader, { borderBottomColor: dividerColor }]}>
        <View accessible accessibilityRole="header" accessibilityLabel={day.date} style={styles.dateGroup}>
          <Text style={[typographyTokens.sheetTitle, fontStyle('600'), { color: colors.textPrimary }]}>{day.dayOfMonth}</Text>
          <View style={[styles.weekday, { backgroundColor: colors.surfaceBorder }]}>
            <Text style={[typographyTokens.caption, fontStyle('600'), { color: colors.textPrimary }]}>{day.weekday}</Text>
          </View>
          <Text style={caption}>{day.monthYear}</Text>
        </View>
        <Text accessibilityLabel={'Deposit: ' + day.deposit} style={[amount, styles.dayAmount, { color: colors.transactionDeposit }]}>{day.deposit}</Text>
        <Text accessibilityLabel={'Withdraw: ' + day.withdraw} style={[amount, styles.dayAmount, { color: colors.destructive }]}>{day.withdraw}</Text>
      </View>
      {day.rows.map(row => <SelectionRow key={row.id} label={row.label} subtitle={model.name} density="history" separator={false} showChevron={false}
        trailing={<View style={styles.movementAmounts}>
          <Text style={[amount, styles.right, { color: row.direction === 'withdraw' ? colors.destructive : colors.transactionDeposit }]}>{row.amount}</Text>
          <Text style={[caption, styles.right, financialFontStyle('400')]}>Balance {row.runningBalance}</Text>
        </View>} />)}
    </Card>)}
    {(!model || model.days.length === 0) && <Card border="outline">
      <View style={styles.summary}>
        <Text style={heading}>{model ? 'No transactions' : 'History unavailable'}</Text>
        <Text style={caption}>{model ? 'Posted movements for this account will appear here.' : 'Verified account history is required.'}</Text>
      </View>
    </Card>}
    {onRetry && <Button label="Retry history" variant="outline" onPress={onRetry} />}
  </ScreenScaffold>;
}

const styles = StyleSheet.create({
  summary: { padding: spacing.lg, gap: spacing.sm },
  columns: { flexDirection: 'row', gap: spacing.sm },
  dateGroup: { flex: 2, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: transactionHistoryTokens.header.gap },
  weekday: { borderRadius: radius.md, paddingHorizontal: spacing.sm },
  dayAmount: { flex: 1, minWidth: 0, textAlign: 'right' },
  right: { textAlign: 'right' },
  dayHeader: { ...transactionHistoryTokens.header, alignItems: 'center', alignSelf: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth },
  summaryColumn: { flex: 1, minWidth: 0, gap: spacing.sm },
  center: { textAlign: 'center' },
  movementAmounts: { flexShrink: 1, minWidth: 0, alignItems: 'flex-end' },
});
