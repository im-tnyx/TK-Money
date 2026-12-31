import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { PasswordField } from '../../shared/ui/password-field';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, spacing, typographyTokens } from '../../shared/theme/tokens';
import { humanBytes } from '../../shared/format/bytes';
import type { useDataBackup } from './use-data-backup';

type Props = Pick<ReturnType<typeof useDataBackup>, 'management' | 'providerOptions'>;
export function RestoreFlowContent({ management: m, providerOptions }: Props) {
  const { colors, fontStyle } = useAppTheme();
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const flow = m.restoreFlow;
  const files = m.state.restoreInventory;
  if (flow.stage === 'source') return <>
    <Card>
      <SelectionRow label="Local Storage" onPress={() => m.chooseRestoreSource('local')} disabled={!m.canRunDeferred}
        leading={<MaterialSymbol name="storage_restore" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      {providerOptions.map(option => <SelectionRow key={option.value} label={option.label} separator disabled
        accessibilityLabel={option.label + ', unavailable'} onPress={() => {}}
        leading={<MaterialSymbol name={option.value === 'google-drive' ? 'add_to_drive' : 'cloud_upload'} size={iconTokens.settingsRow} color={colors.textSecondary} />} />)}
      <SelectionRow label="Choose backup file" separator onPress={m.pickBackup} disabled={!m.canRunDeferred}
        leading={<MaterialSymbol name="download_file" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
    {flow.source === 'local' && <>
      <Text style={caption}>Local backups</Text>
      {files && files.length > 0 ? <Card>{files.map((item, index) => <SelectionRow key={item.id} label={m.state.verifiedArtifacts?.[item.id.slice(0, 32)]?.createdAt ?? item.id}
        subtitle={humanBytes(item.bytes)} separator={index > 0} onPress={() => m.selectArtifact(item.id)} disabled={!m.canRunDeferred} />)}</Card>
        : <Text style={caption}>{files === undefined ? 'Checking local backups…' : files === null ? 'Local backup inventory could not be read. Retry Local Storage.' : 'No finalized local backups found. Choose a backup file.'}</Text>}
    </>}
    <Text style={caption}>Cloud account connection is unavailable in this build.</Text>
  </>;
  if (flow.stage === 'details') return <>
    <View style={styles.center}>
      <MaterialSymbol name={m.restorePasswordRequired ? 'cloud_lock' : 'cloud'} size={iconTokens.backupSummary} color={colors.textPrimary} />
      <Text style={body}>{m.restorePasswordRequired ? 'Unlock backup' : 'Backup found'}</Text>
    </View>
    <Card>
      {m.restoreLocationRows.map((row, index) => <SelectionRow key={row.label} label={row.label} value={row.value} separator={index > 0} showChevron={false} />)}
      <SelectionRow label="Last backup" value={m.state.verifiedArtifacts?.[m.artifactId ?? '']?.digest === flow.candidate?.digest ? m.state.verifiedArtifacts?.[m.artifactId ?? '']?.createdAt ?? '—' : '—'} separator showChevron={false} />
      <SelectionRow label="Backup size" value={flow.candidate ? humanBytes(flow.candidate.bytes) : '—'} separator showChevron={false} />
    </Card>
    {m.restorePasswordRequired ? <>
      <Text style={caption}>Enter the original backup password. The complete backup is authenticated and reconstructed in isolation.</Text>
      <PasswordField accessibilityLabel="Restore backup password" placeholder="Backup password" secureTextEntry={!m.showPassword}
        disabled={!m.canRunDeferred} maxLength={256} value={m.password} onChangeText={m.setPassword}
        visibilityToggleDisabled={!m.passwordFocused} onFocus={m.focusPassword} onBlur={m.blurPassword}
        onToggleVisibility={m.togglePasswordVisibility} />
    </> : null}
    <Text style={[body, { color: colors.destructive }]}>Full restore replaces current financial data and restores the saved app preferences when execution is enabled.</Text>
    <Text style={caption}>Review the backup before continuing. UI preview only. No data or settings will be changed.</Text>
  </>;
  return <View style={styles.center}>
    {flow.complete ? <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} /> : <ActivityIndicator size="large" color={colors.accent} />}
    <Text accessibilityLiveRegion="polite" style={[body, styles.text]}>{flow.complete ? 'Preview complete' : 'Preparing restore preview…'}</Text>
    <Text style={[caption, styles.text]}>{flow.complete ? 'No data restored. Your accounts and settings are unchanged.' : 'No data is being written.'}</Text>
    {m.state.preview && <Card>
      <SelectionRow label="Verified backup" value={m.state.preview.createdAt} showChevron={false} />
      <SelectionRow label="Accounts in backup" value={String(m.state.preview.accountCount)} separator showChevron={false} />
      <SelectionRow label="Backup size" value={humanBytes(m.state.preview.bytes)} separator showChevron={false} />
    </Card>}
  </View>;
}
const styles = StyleSheet.create({ center: { alignItems: 'center', gap: spacing.md }, text: { textAlign: 'center' } });
