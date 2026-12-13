import { DataManagementSheet } from './data-management-sheet';
import { StyleSheet, Text } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, typographyTokens, settingsLayoutTokens } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';
type Props = ReturnType<typeof useDataBackup>;
export function DataBackupScreen(props: Props) {
  const { colors, fontStyle } = useAppTheme();
  return <SettingsScaffold title="Data & Backup" onBack={props.back} overlay={<DataManagementSheet {...props} />}>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Backup & Restore</Text>
    <Card>
      <SelectionRow label="Backup" onPress={props.openManageBackup} disabled={props.state.busy || props.management.state.busy}
        leading={<MaterialSymbol name="storage_backup" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Restore" onPress={props.management.openRestore} disabled={!props.management.canOpen || props.visible} separator
        leading={<MaterialSymbol name="storage_restore" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>

    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Data Management</Text>
    <Card>
      <SelectionRow label="Export data" onPress={props.management.openExport} disabled={!props.management.canOpen || props.visible}
        leading={<MaterialSymbol name="upload_file" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Import data" onPress={props.management.openImport} disabled={!props.management.canOpen || props.visible} separator
        leading={<MaterialSymbol name="download_file" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Storage information" onPress={props.openStorage} disabled={props.state.busy || props.management.state.busy} separator
        leading={<MaterialTabIcon name="database" weight={200} size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
    {props.management.state.error ? <Text accessibilityRole="alert" style={[styles.body, fontStyle('400'), { color: colors.destructive }]}>{props.management.state.error}</Text>
      : (props.management.state.busy || props.management.state.phase.startsWith('Import verified:') ||
        props.management.state.phase.startsWith('Export file written') || props.management.state.phase.startsWith('Encrypted backup copy verified.')) &&
        <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>{props.management.state.phase}</Text>}

    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Reset</Text>
    <Card>
      <SelectionRow label="Reset contents only" tone="destructive" onPress={props.management.openFinancialReset} disabled={!props.management.canOpen || props.visible}
        accessibilityHint="Execution unavailable. Opens reset information."
        leading={<MaterialSymbol name="ink_eraser" size={iconTokens.settingsRow} color={colors.destructive} />} />
      <SelectionRow label="Complete reset" tone="destructive" onPress={props.management.openAppReset} disabled={!props.management.canOpen || props.visible} separator
        accessibilityHint="Execution unavailable. Opens reset information."
        leading={<MaterialSymbol name="delete" weight={200} size={iconTokens.settingsRow} color={colors.destructive} />} />
    </Card>
    <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Restore replacement and reset remain unavailable.</Text>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
