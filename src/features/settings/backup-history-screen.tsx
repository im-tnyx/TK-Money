import { Text } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { DataManagementSheet } from './data-management-sheet';
import { humanBytes } from '../../shared/format/bytes';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';
export function BackupHistoryScreen(p: ReturnType<typeof useDataBackup>) {
  const { colors, fontStyle } = useAppTheme();
  return <SettingsScaffold title="Backup history" onBack={p.back} overlay={<DataManagementSheet {...p} />}>
    <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Local and cloud backups are classified separately. Saved files are not trusted until authenticated. Earlier backups are preserved; deletion and automatic cleanup are unavailable.</Text>
    {p.state.history.map((f, i) => <Card key={f.id}>
      <SelectionRow label={'Backup ' + (i + 1)} value="Local" subtitle="This device · app private storage" showChevron={false} />
      <SelectionRow label="Backup creation time" value={p.state.receipt?.id + '.tkmoneybackup' === f.id ? p.state.receipt!.createdAt : p.management.state.verifiedArtifacts?.[f.id.slice(0, 32)]?.createdAt ? p.management.state.verifiedArtifacts[f.id.slice(0, 32)].createdAt : 'Unavailable'} showChevron={false} />
      <SelectionRow label="Backup size" value={humanBytes(f.bytes)} showChevron={false} />
      <SelectionRow label="Integrity verification status" value={f.status === 'incomplete' ? 'Incomplete' : p.state.receipt?.id + '.tkmoneybackup' === f.id ? 'Verified at creation; not rechecked' : p.management.state.verifiedArtifacts?.[f.id.slice(0, 32)] ? 'Reverified this session; may change later' : 'Not rechecked'} showChevron={false} />
      <SelectionRow label="Restore" subtitle="Authenticate and preview; replacement unavailable" disabled={f.status === 'incomplete' || !p.management.canOpen} onPress={() => { p.management.openRestore(); p.management.selectArtifact(f.id); }} />
    </Card>)}
    {!p.state.history.length && <SelectionRow label="Local backups" value={p.state.storage && !p.state.error ? 'No saved files observed' : 'Unavailable'} showChevron={false} />}
    <Card><SelectionRow label="Cloud backups" value="Unavailable" subtitle="No verified provider connection" showChevron={false} /></Card>
    <SelectionRow label="Refresh history" disabled={p.state.busy || p.management.state.busy} onPress={p.inspect} />
  </SettingsScaffold>;
}
