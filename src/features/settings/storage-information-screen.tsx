import { Text } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import type { useStorageInformation } from './use-storage-information';
export function StorageInformationScreen(p: ReturnType<typeof useStorageInformation>) {
  const { colors, fontStyle } = useAppTheme(); const heading = [typographyTokens.sectionHeading, fontStyle('700'), { color: colors.textSecondary }];
  return <SettingsScaffold title="Storage information" onBack={p.back}>
    <Text accessibilityRole="header" style={heading}>Summary</Text><Card><SelectionRow label="Total local data size" value="Unavailable" showChevron={false} /></Card>
    <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Only independently measured categories are shown. A complete local total is unavailable. Cloud storage is separate.</Text>
    <Text accessibilityRole="header" style={heading}>Storage usage</Text><Card><SelectionRow label="Financial data" value="Unavailable" showChevron={false} /><SelectionRow label="Local backups" value={p.localBytes} showChevron={false} /><SelectionRow label="Other local data" value="Unavailable" showChevron={false} /></Card>
    <Text accessibilityRole="header" style={heading}>Financial data</Text><Card><SelectionRow label="Accounts" value={p.accounts} showChevron={false} /><SelectionRow label="Archived accounts" value={p.archived} showChevron={false} /><SelectionRow label="Transactions" value={p.transactions} showChevron={false} /></Card>
    <Text accessibilityRole="header" style={heading}>Backups</Text><Card><SelectionRow label="Local backups" value={p.backups} subtitle="Saved files; integrity must be checked before use" showChevron={false} /><SelectionRow label="Cloud backups" value="Unavailable" showChevron={false} /><SelectionRow label="Cloud storage used" value="Unavailable" showChevron={false} /></Card>
    <SelectionRow label="Refresh information" onPress={p.refresh} disabled={p.busy} />
  </SettingsScaffold>;
}
