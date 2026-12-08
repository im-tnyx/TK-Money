import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { spacing, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SelectionRow } from '../../shared/ui/selection-row';
import type { useAccountDetail } from './use-account-detail';

export function AccountDetailScreen({ model, message, onRetry, onBack }: ReturnType<typeof useAccountDetail>) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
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
          <Text style={[amount, styles.center]}>{model?.deposit ?? '\u2014'}</Text>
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
    <Text accessibilityRole="header" style={heading}>Transaction History</Text>
    {model?.days.map(day => <Card key={day.date} border="outline">
      <View style={[styles.columns, styles.dayHeader]}>
        <View style={styles.column}>
          <Text style={caption}>Date</Text>
          <Text accessibilityRole="header" style={heading}>{day.date}</Text>
        </View>
        <View style={[styles.column, styles.rightColumn]}>
          <Text style={caption}>Deposit</Text>
          <Text style={[amount, styles.right]}>{day.deposit}</Text>
        </View>
        <View style={[styles.column, styles.rightColumn]}>
          <Text style={caption}>Withdraw</Text>
          <Text style={[amount, styles.right, { color: colors.destructive }]}>{day.withdraw}</Text>
        </View>
      </View>
      {day.rows.map(row => <SelectionRow key={row.id} label={row.label} separator showChevron={false}
        trailing={<Text style={[amount, styles.rowAmount, row.direction === 'withdraw' && { color: colors.destructive }]}>{row.amount}</Text>} />)}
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
  column: { flex: 1, gap: spacing.sm },
  rightColumn: { alignItems: 'flex-end' },
  right: { textAlign: 'right' },
  dayHeader: { padding: spacing.lg },
  summaryColumn: { flex: 1, minWidth: 0, gap: spacing.sm },
  center: { textAlign: 'center' },
  rowAmount: { flexShrink: 1, textAlign: 'right' },
});
