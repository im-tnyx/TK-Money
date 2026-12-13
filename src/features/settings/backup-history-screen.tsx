import { Text } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { DataManagementSheet } from './data-management-sheet';
import { humanBytes } from '../../shared/format/bytes';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';
export function BackupHistoryScreen(p: ReturnType<typeof useDataBackup>) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  return <SettingsScaffold title="Backup history" onBack={p.back} overlay={<>
    <DataManagementSheet {...p} />
    <BottomSheet visible={p.sheet === 'retention'} title="Keep last backups" backdropLabel="Close retention settings"
      dismissLabel="Close" onDismiss={p.dismiss} reduceMotion={p.reduceMotion} dismissDisabled={p.controlsBusy}>
      {([7, 15, 30] as const).map((value, index) => <SelectionRow key={value} label={value + ' backups'} separator={index > 0}
        value={p.automatic.settings.retention === value ? 'Preferred' : undefined}
        disabled={!p.canChoosePreferences} onPress={() => p.chooseRetention(value)} />)}
      <Text style={body}>Retention is a preference only. Existing backups will not be deleted automatically.</Text>
    </BottomSheet>
  </>}>
    <Card>
      <SelectionRow label="Keep last backups" value={p.automatic.ready ? String(p.automatic.settings.retention) : 'Unavailable'}
        onPress={() => p.openSheet('retention')} disabled={!p.canChoosePreferences || p.management.visible} />
    </Card>
    {p.automatic.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.automatic.error}</Text>}
    <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Local and cloud backups are classified separately. Saved files are not trusted until authenticated. Earlier backups are preserved; deletion and automatic cleanup are unavailable.</Text>
    {p.state.history.map((f, i) => <Card key={f.id}>
      <SelectionRow label={'Backup ' + (i + 1)} value="Local" subtitle="This device · app private storage" showChevron={false} />
      <SelectionRow label="Backup creation time" value={p.state.receipt?.id + '.tkmoneybackup' === f.id ? p.state.receipt!.createdAt : p.management.state.verifiedArtifacts?.[f.id.slice(0, 32)]?.createdAt ? p.management.state.verifiedArtifacts[f.id.slice(0, 32)].createdAt : 'Unavailable'} showChevron={false} />
      <SelectionRow label="Backup size" value={humanBytes(f.bytes)} showChevron={false} />
      <SelectionRow label="Integrity verification status" value={f.status === 'incomplete' ? 'Incomplete' : p.state.receipt?.id + '.tkmoneybackup' === f.id ? 'Verified at creation; not rechecked' : p.management.state.verifiedArtifacts?.[f.id.slice(0, 32)] ? 'Reverified this session; may change later' : 'Not rechecked'} showChevron={false} />
      <SelectionRow label="Restore" subtitle="Authenticate and preview; replacement unavailable" disabled={f.status === 'incomplete' || !p.management.canOpen || p.controlsBusy || p.sheet !== null} onPress={() => { p.management.openRestore(); p.management.selectArtifact(f.id); }} />
    </Card>)}
    {!p.state.history.length && <SelectionRow label="Local backups" value={p.state.storage && !p.state.error ? 'No saved files observed' : 'Unavailable'} showChevron={false} />}
    <Card><SelectionRow label="Cloud backups" value="Unavailable" subtitle="No verified provider connection" showChevron={false} /></Card>
    <SelectionRow label="Refresh history" disabled={p.controlsBusy || p.sheet !== null || p.management.visible} onPress={p.inspect} />
  </SettingsScaffold>;
}
