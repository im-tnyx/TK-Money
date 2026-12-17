import { StyleSheet, Text, View } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, spacing, typographyTokens, settingsLayoutTokens } from '../../shared/theme/tokens';
import type { useStorageInformation } from './use-storage-information';

export function StorageInformationScreen(p: ReturnType<typeof useStorageInformation>) {
  const { colors, fontStyle } = useAppTheme();
  const heading = [styles.heading, fontStyle('700'), { color: colors.textSecondary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  return <SettingsScaffold title="Storage information" onBack={p.back} refresh={{ refreshing: p.busy, onRefresh: p.refresh }}>
    <Card layout="content">
      <View style={styles.summary}>
        <MaterialTabIcon name="database" weight={300} size={iconTokens.backupSummary} color={colors.textPrimary} />
        <Text accessible accessibilityHint="Use the refresh action to update storage information."
          accessibilityActions={p.busy ? [] : [{ name: 'refresh', label: 'Refresh information' }]}
          onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName === 'refresh' && !p.busy) p.refresh(); }}
          style={[typographyTokens.sheetTitle, fontStyle('600'), { color: colors.textPrimary }]}>{p.measuredTotal}</Text>
        <Text accessibilityLiveRegion="polite" style={caption}>{p.statusLabel}</Text>
      </View>
    </Card>
    <Text accessibilityRole="header" style={heading}>Storage usage</Text>
    <Card>
      <SelectionRow label="Financial data" value={p.databaseSize} showChevron={false} />
      <SelectionRow label="Local backups" value={p.localBytes} separator showChevron={false} />
    </Card>
    <Text accessibilityRole="header" style={heading}>Financial data</Text>
    <Card>
      <SelectionRow label="Total accounts" value={p.accounts} showChevron={false} />
      <SelectionRow label="Active accounts" value={p.active} separator showChevron={false} />
      <SelectionRow label="Archived accounts" value={p.archived} separator showChevron={false} />
      <SelectionRow label="Transactions" value={p.transactions} separator showChevron={false} />
    </Card>
    <Text accessibilityRole="header" style={heading}>Backups</Text>
    <Card>
      <SelectionRow label="Saved backups" value={p.backups} showChevron={false} />
      <SelectionRow label="Local backup storage" value={p.localBytes} separator showChevron={false} />
    </Card>
    {p.cloud !== null && <>
      <Text accessibilityRole="header" style={heading}>Cloud backups</Text>
      <Card>
        <SelectionRow label="Backup location" value={p.cloud.location} showChevron={false} />
        <SelectionRow label="Saved backups" value={p.cloud.backups} separator showChevron={false} />
        <SelectionRow label="Cloud storage used" value={p.cloud.bytes} separator showChevron={false} />
      </Card>
    </>}
    <Text style={caption}>Includes financial data storage and local backup files. Other app files and cloud storage are not included.</Text>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  summary: { alignItems: 'center', gap: spacing.md },
});
