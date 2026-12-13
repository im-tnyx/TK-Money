import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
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
  return <SettingsScaffold title="Storage information" onBack={p.back}>
    <Card layout="content">
      <View style={styles.summary}>
        <MaterialTabIcon name="database" weight={300} size={iconTokens.backupSummary} color={colors.textPrimary} />
        {p.busy ? <ActivityIndicator color={colors.accent} /> : <Text style={[typographyTokens.sheetTitle, fontStyle('600'), { color: colors.textPrimary }]}>{p.measuredTotal}</Text>}
        <Text accessibilityLiveRegion="polite" style={caption}>{p.busy ? 'Reading storage information…' : 'Measured local storage'}</Text>
      </View>
      <Text style={caption}>Database page allocation and local backup files only. Other app files, database journal files and cloud storage are not included.</Text>
    </Card>
    <Text accessibilityRole="header" style={heading}>Database information</Text>
    <Card>
      <SelectionRow label="Database size" value={p.databaseSize} showChevron={false} />
      <SelectionRow label="Schema version" value={p.schemaVersion} separator showChevron={false} />
      <SelectionRow label="Accounts" value={p.accounts} separator showChevron={false} />
      <SelectionRow label="Archived accounts" value={p.archived} separator showChevron={false} />
      <SelectionRow label="Transactions" value={p.transactions} separator showChevron={false} />
    </Card>
    <Text accessibilityRole="header" style={heading}>Backup information</Text>
    <Card>
      <SelectionRow label="Local backup storage" value={p.localBytes} showChevron={false} />
      <SelectionRow label="Saved backups" value={p.backups} separator showChevron={false} />
    </Card>
    <Text style={caption}>Backup storage includes incomplete local files. Saved backup counts exclude incomplete files; integrity is checked before use.</Text>
    <Card><SelectionRow label="Refresh information" onPress={p.refresh} disabled={p.busy} /></Card>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  summary: { alignItems: 'center', gap: spacing.md },
});
