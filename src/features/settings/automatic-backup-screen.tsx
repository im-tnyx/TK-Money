import { Text, StyleSheet } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { ToggleIndicator } from '../../shared/ui/toggle';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens, settingsLayoutTokens } from '../../shared/theme/tokens';
import type { useAutomaticBackup } from './use-automatic-backup';
export function AutomaticBackupScreen(p: ReturnType<typeof useAutomaticBackup>) {
  const { colors, fontStyle } = useAppTheme(); const heading = [styles.heading, fontStyle('700'), { color: colors.textSecondary }], body = [styles.body, fontStyle('400'), { color: colors.textSecondary }];
  return <SettingsScaffold title="Automatic backup" onBack={p.back}>
    <Card><SelectionRow label="Automatic backup" value={p.status} subtitle="Cloud backup is unavailable until secure setup is verified" disabled showChevron={false} trailing={<ToggleIndicator value={false} />} /></Card>
    <Text accessibilityRole="header" style={heading}>Backup destination</Text>
    <Card>{(['icloud', 'google-drive'] as const).map(v => <SelectionRow key={v} label={v === 'icloud' ? 'iCloud' : 'Google Drive'} value={p.settings.destination === v ? 'Selected' : undefined} disabled={!p.ready || p.busy} onPress={() => p.destination(v)} />)}</Card>
    <Text accessibilityRole="header" style={heading}>Schedule</Text>
    <Card>{(['daily', 'weekly', 'monthly'] as const).map(v => <SelectionRow key={v} label={v === 'daily' ? 'Daily' : v === 'weekly' ? 'Weekly' : 'Monthly'} value={p.settings.schedule === v ? 'Selected' : undefined} disabled={!p.ready || p.busy} onPress={() => p.schedule(v)} />)}</Card>
    <Text accessibilityRole="header" style={heading}>Preferences</Text>
    <Card><SelectionRow label="Wi-Fi only" accessibilityRole="switch" checked={p.settings.wifiOnly} trailing={<ToggleIndicator value={p.settings.wifiOnly} />} disabled={!p.ready || p.busy} onPress={p.wifi} />
      {([7, 15, 30] as const).map(n => <SelectionRow key={n} label={'Keep last ' + n + ' backups'} value={p.settings.retention === n ? 'Selected' : undefined} disabled={!p.ready || p.busy} onPress={() => p.retention(n)} />)}
      <SelectionRow label="Last successful backup" value={p.lastSuccess} showChevron={false} /><SelectionRow label="Connection status" value={p.connection} showChevron={false} />
      <SelectionRow label="Backup progress" value="Not running" showChevron={false} /></Card>
    <Text style={body}>Preferences can be saved while automatic backup is Off. No cloud upload, background job or retention deletion is activated.</Text>
    <Text style={body}>{p.prerequisite}</Text>{p.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.error}</Text>}
  </SettingsScaffold>;
}
const styles = StyleSheet.create({ heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset }, body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset } });
