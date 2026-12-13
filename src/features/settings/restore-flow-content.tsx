import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { PasswordField } from '../../shared/ui/password-field';
import { CheckboxIndicator } from '../../shared/ui/checkbox-indicator';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, spacing, typographyTokens } from '../../shared/theme/tokens';
import { humanBytes } from '../../shared/format/bytes';
import { AccountGroupIcon } from '../accounts/account-group-icon';
import type { useDataBackup } from './use-data-backup';

type Props = Pick<ReturnType<typeof useDataBackup>, 'management' | 'state' | 'providerOptions'>;
export function RestoreFlowContent({ management: m, state, providerOptions }: Props) {
  const { colors, fontStyle } = useAppTheme();
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const flow = m.restoreFlow;
  const sample = flow.source === 'sample';
  const files = state.history.filter(file => file.status !== 'incomplete');
  const file = files.find(item => item.id === m.artifactId + '.tkmoneybackup');
  if (flow.stage === 'source') return <>
    <Card>
      <SelectionRow label="Local Storage" onPress={() => m.chooseRestoreSource('local')} disabled={!m.canOpen}
        leading={<MaterialSymbol name="storage_restore" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      {providerOptions.map(option => <SelectionRow key={option.value} label={option.label} separator disabled
        accessibilityLabel={option.label + ', unavailable'} onPress={() => {}}
        leading={<MaterialSymbol name={option.value === 'google-drive' ? 'add_to_drive' : 'cloud_upload'} size={iconTokens.settingsRow} color={colors.textSecondary} />} />)}
      <SelectionRow label="Choose backup file" separator onPress={m.pickBackup} disabled={!m.canOpen}
        leading={<MaterialSymbol name="download_file" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
    {flow.source === 'local' && <>
      <Text style={caption}>Local backups</Text>
      {files.length > 0 ? <Card>{files.map((item, index) => <SelectionRow key={item.id} label={m.state.verifiedArtifacts?.[item.id.slice(0, 32)]?.createdAt ?? item.id}
        subtitle={humanBytes(item.bytes)} separator={index > 0} onPress={() => m.selectArtifact(item.id)} disabled={!m.canOpen} />)}</Card>
        : <Text style={caption}>No finalized local backup observed. Choose a file or refresh Storage information.</Text>}
    </>}
    <Text style={caption}>Cloud account connection is unavailable in this build. Existing backups are encrypted.</Text>
    <Card><SelectionRow label="Try restore preview" subtitle="Sample accounts only. No backup required." onPress={() => m.chooseRestoreSource('sample')} disabled={!m.canOpen} /></Card>
  </>;
  if (flow.stage === 'details') return <>
    <View style={styles.center}>
      <MaterialSymbol name={sample ? 'cloud' : 'cloud_lock'} size={iconTokens.backupSummary} color={colors.textPrimary} />
      <Text style={body}>{sample ? 'Sample backup' : 'Unlock backup'}</Text>
    </View>
    <Card>
      <SelectionRow label="Location" value={sample ? 'UI preview' : flow.source === 'file' ? 'Selected file' : 'Local Storage'} showChevron={false} />
      <SelectionRow label="Last backup" value={sample ? 'Sample only' : m.state.verifiedArtifacts?.[m.artifactId ?? '']?.createdAt ?? '—'} separator showChevron={false} />
      <SelectionRow label="Backup size" value={file ? humanBytes(file.bytes) : '—'} separator showChevron={false} />
      <SelectionRow label="Encryption" value={sample ? 'Not applicable' : 'On'} separator showChevron={false} />
    </Card>
    {sample ? <Text style={caption}>This is a UI-only example. No password or real file is needed.</Text> : <>
      <Text style={caption}>Enter the original backup password. Accounts are shown only after authentication and isolated reconstruction.</Text>
      <PasswordField accessibilityLabel="Restore backup password" placeholder="Backup password" secureTextEntry={!m.showPassword}
        disabled={!m.canOpen} maxLength={256} value={m.password} onChangeText={m.setPassword}
        visibilityToggleDisabled={!m.passwordFocused} onFocus={m.focusPassword} onBlur={m.blurPassword}
        onToggleVisibility={m.togglePasswordVisibility} />
    </>}
  </>;
  if (flow.stage === 'accounts') return <>
    <Text style={caption}>{sample ? 'Sample accounts · UI preview' : 'Verified backup · UI preview only'}</Text>
    {!sample && m.state.preview && <Card>
      <SelectionRow label="Last backup" value={m.state.preview.createdAt} showChevron={false} />
      <SelectionRow label="Backup size" value={humanBytes(m.state.preview.bytes)} separator showChevron={false} />
    </Card>}
    <Card>
      <SelectionRow label="Select all accounts" accessibilityRole="checkbox" checked={m.restoreAccounts.length > 0 && flow.selectedIds.length === m.restoreAccounts.length}
        trailing={<CheckboxIndicator selected={m.restoreAccounts.length > 0 && flow.selectedIds.length === m.restoreAccounts.length} />}
        showChevron={false} disabled={!m.canOpen || !m.restoreAccounts.length} onPress={m.toggleAllRestoreAccounts} />
      {m.restoreAccounts.map(account => <SelectionRow key={account.id} label={account.name} subtitle={account.currency + (account.status === 'archived' ? ' · Archived' : '')}
        leading={<AccountGroupIcon group={account.type} />} accessibilityRole="checkbox" checked={flow.selectedIds.includes(account.id)}
        trailing={<CheckboxIndicator selected={flow.selectedIds.includes(account.id)} />} separator showChevron={false} disabled={!m.canOpen}
        onPress={() => m.toggleRestoreAccount(account.id)} />)}
    </Card>
    <Card><SelectionRow label="Restore app settings" accessibilityRole="checkbox" checked={flow.settings}
      trailing={<CheckboxIndicator selected={flow.settings} />} showChevron={false} disabled={!m.canOpen} onPress={m.toggleRestoreSettings} /></Card>
    <Text style={caption}>{flow.selectedIds.length} of {m.restoreAccounts.length} accounts selected. No data will be replaced. Actual restore requires conflict and linked-record validation.</Text>
  </>;
  return <View style={styles.center}>
    {flow.complete ? <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} /> : <ActivityIndicator size="large" color={colors.accent} />}
    <Text accessibilityLiveRegion="polite" style={[body, styles.text]}>{flow.complete ? 'Preview complete' : 'Preparing restore preview…'}</Text>
    <Text style={[caption, styles.text]}>{flow.complete ? 'No data restored. Your accounts and settings are unchanged.' : 'No data is being written.'}</Text>
  </View>;
}
const styles = StyleSheet.create({ center: { alignItems: 'center', gap: spacing.md }, text: { textAlign: 'center' } });
