import { DataManagementSheet } from './data-management-sheet';
import { StyleSheet, Text } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, typographyTokens, settingsLayoutTokens } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';
type Props = ReturnType<typeof useDataBackup>;
export function DataBackupScreen(props: Props) {
  const { colors, fontStyle } = useAppTheme();
  return <SettingsScaffold title="Data & Backup" onBack={props.back} overlay={<>
    <DataManagementSheet {...props} />
    <BottomSheet visible={props.visible} title="Create backup" backdropLabel="Cancel backup password entry"
      dismissLabel="Cancel" onDismiss={props.dismiss} reduceMotion={props.reduceMotion} keyboardAvoiding
      footer={<Button label="Create encrypted backup" onPress={props.submit} disabled={!props.canSubmit} width="full" />}>
      <Text style={[styles.body, fontStyle('400'), { color: colors.textPrimary }]}>Use 12–256 characters. Prefer several unrelated words. A lost password cannot be recovered. Never reuse an important account password.</Text>
      <InputField accessibilityLabel="Backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
        maxLength={256} value={props.password} onChangeText={props.setPassword} variant="outline" padding="inset" />
      <InputField accessibilityLabel="Confirm backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
        maxLength={256} value={props.confirmation} onChangeText={props.setConfirmation} variant="outline" padding="inset" />
    </BottomSheet>
  </>}>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Backup & Restore</Text>
    <Card>
      <SelectionRow label="Create backup" subtitle="Back up your financial data" onPress={props.open} disabled={!props.canCreate}
        leading={<MaterialSymbol name="grid_view" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Restore backup" subtitle="Restore from an existing backup — authenticate and preview; replacement unavailable" onPress={props.management.openRestore} disabled={!props.management.canOpen || props.visible} separator />
    </Card>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Data Management</Text>
    <Card>
      <SelectionRow label="Export data" subtitle="Portable unencrypted financial records" onPress={props.management.openExport} disabled={!props.management.canOpen || props.visible} />
      <SelectionRow label="Storage information" subtitle="Refresh last-inspected storage and backup file information" onPress={props.inspect} disabled={props.state.busy || props.management.state.busy} separator />
      <SelectionRow label="Active storage mode" value={props.state.storage ? 'Synthetic local storage only' : 'Unavailable'} showChevron={false} separator />
      <SelectionRow label="Database schema version" value={props.state.storage ? String(props.state.storage.schemaVersion) : 'Unavailable'} showChevron={false} />
      <SelectionRow label="Account count" value={props.state.storage ? String(props.state.storage.accountCount) : 'Unavailable'} showChevron={false} />
      <SelectionRow label="Database allocated size" subtitle="SQLite pages; excludes WAL and journal files" value={props.state.storage ? String(props.state.storage.databaseBytes) + ' bytes' : 'Unavailable'} showChevron={false} />
    </Card>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Backup status</Text>
    <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textPrimary }]}>{props.state.phase}</Text>
    <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>{props.state.availability.message}</Text>
    {props.state.error && <Text accessibilityRole="alert" style={[styles.body, fontStyle('400'), { color: colors.destructive }]}>{props.state.error}</Text>}
    {props.state.receipt && <Card>
      <SelectionRow label="Verified at creation" value={props.state.receipt.createdAt} showChevron={false} />
      <SelectionRow label="Backup file size" value={String(props.state.receipt.bytes) + ' bytes'} showChevron={false} />
    </Card>}
    <Card>{props.state.history.length === 0
      ? <SelectionRow label="Backup history" value={props.state.storage && !props.state.error ? 'No saved files observed' : 'Unavailable'} showChevron={false} />
      : props.state.history.map((file, index) => <SelectionRow key={file.id} label={file.id} separator={index > 0}
        subtitle={file.status === 'incomplete' ? 'Incomplete backup' : 'Saved file — integrity not rechecked'} value={String(file.bytes) + ' bytes'} showChevron={false} />)}</Card>
    <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Backups stay in this app’s private storage on this device and may be lost through uninstall or device loss. Restore preparation selects saved private backups; replacement remains unavailable until safety prerequisites are verified. OS-managed backups may include app files.</Text>
    <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textPrimary }]}>{props.management.state.phase}</Text>
    {props.management.state.error && <Text accessibilityRole="alert" style={[styles.body, fontStyle('400'), { color: colors.destructive }]}>{props.management.state.error}</Text>}
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Reset</Text>
    <Card>
      <SelectionRow label="Reset financial data" subtitle="Delete financial records. Keep preferences." value="Execution unavailable" tone="destructive" onPress={props.management.openFinancialReset} disabled={!props.management.canOpen || props.visible} />
      <SelectionRow label="Reset entire app" subtitle="Start fresh with default settings." value="Execution unavailable" tone="destructive" onPress={props.management.openAppReset} disabled={!props.management.canOpen || props.visible} separator />
    </Card>
    <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Reset actions permanently delete data. Create a backup before continuing. Backup creation is available; restoration and reset execution remain blocked until safety prerequisites are verified.</Text>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
