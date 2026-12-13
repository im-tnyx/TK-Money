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
    <BottomSheet visible={props.visible} title="Back up" backdropLabel="Cancel backup password entry"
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
      <SelectionRow label="Back up" subtitle="Create an encrypted backup" onPress={props.open} disabled={!props.canCreate} leading={<MaterialSymbol name="grid_view" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Restore" subtitle="Restore from an existing backup" onPress={props.management.openRestore} disabled={!props.management.canOpen || props.visible} separator />
      <SelectionRow label="Backup history" subtitle="View and manage saved backups" onPress={props.openHistory} disabled={props.state.busy || props.management.state.busy} separator />
    </Card>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Automatic Backup</Text>
    <Card><SelectionRow label="Automatic backup" subtitle="iCloud or Google Drive" value={props.automatic.status} onPress={props.openAutomatic} />
      <SelectionRow label="Last successful backup" value={props.state.receipt?.createdAt ?? 'Unavailable'} showChevron={false} separator /></Card>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Data Management</Text>
    <Card><SelectionRow label="Export data" subtitle="Export financial records" onPress={props.management.openExport} disabled={!props.management.canOpen || props.visible} />
      <SelectionRow label="Import data" subtitle="Import financial records" onPress={props.management.openImport} disabled={!props.management.canOpen || props.visible} separator />
      <SelectionRow label="Storage information" subtitle="View data and storage usage" onPress={props.openStorage} disabled={props.state.busy || props.management.state.busy} separator /></Card>
    <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>{props.state.busy ? props.state.phase : props.state.error ? 'Backup unavailable or not confirmed. Close account editors, finish pending recovery and refresh Storage information to retry.' : props.state.phase}</Text>
    <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textPrimary }]}>{props.management.state.phase}</Text>
    {props.management.state.error && <Text accessibilityRole="alert" style={[styles.body, fontStyle('400'), { color: colors.destructive }]}>{props.management.state.error}</Text>}
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Reset</Text>
    <Card><SelectionRow label="Reset contents only" subtitle="Delete financial data. Keep settings." value="Execution unavailable" tone="destructive" onPress={props.management.openFinancialReset} disabled={!props.management.canOpen || props.visible} />
      <SelectionRow label="Complete reset" subtitle="Start fresh with default settings." value="Execution unavailable" tone="destructive" onPress={props.management.openAppReset} disabled={!props.management.canOpen || props.visible} separator /></Card>
    <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Reset actions permanently delete financial data. Create a verified backup before continuing.</Text>
    <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Restore replacement and reset remain unavailable until safe recovery is verified. Private backups may be lost on uninstall or device loss. Keep an encrypted portable copy and its password separately.</Text>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
