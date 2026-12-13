import { DataManagementSheet } from './data-management-sheet';
import { StyleSheet, Text } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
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
      <Text style={[styles.body, fontStyle('400'), { color: colors.textPrimary }]}>Use 12–256 characters. Prefer several unrelated words. A lost password cannot be recovered. Never reuse an important account password. Private backups may be lost on uninstall or device loss. Keep an encrypted portable copy and its password separately.</Text>
      <InputField accessibilityLabel="Backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
        maxLength={256} value={props.password} onChangeText={props.setPassword} variant="outline" padding="inset" />
      <InputField accessibilityLabel="Confirm backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
        maxLength={256} value={props.confirmation} onChangeText={props.setConfirmation} variant="outline" padding="inset" />
    </BottomSheet>
  </>}>
    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Backup & Restore</Text>
    <Card>
      <SelectionRow label="Back up" onPress={props.open} disabled={!props.canCreate}
        leading={<MaterialSymbol name="save" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Restore" onPress={props.management.openRestore} disabled={!props.management.canOpen || props.visible} separator
        leading={<MaterialSymbol name="autorenew" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Backup history" onPress={props.openHistory} disabled={props.state.busy || props.management.state.busy} separator
        leading={<MaterialSymbol name="schedule" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
    {props.state.busy ? <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>{props.state.phase}</Text>
      : props.state.error ? <Text accessibilityRole="alert" style={[styles.body, fontStyle('400'), { color: colors.destructive }]}>{props.state.receipt
        ? 'Backup verified at creation. History could not be refreshed. Open Storage information to retry.'
        : 'Backup unavailable or not confirmed. Close account editors, finish pending recovery and refresh Storage information to retry.'}</Text>
      : props.state.receipt ? <Text accessibilityLiveRegion="polite" style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Backup created and verified.</Text>
      : props.state.availability.status !== 'ready' ? <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Backup unavailable. Open Storage information to check availability.</Text> : null}

    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Automatic Backup</Text>
    <Card>
      <SelectionRow label="Automatic backup" value={props.automatic.status} onPress={props.openAutomatic}
        leading={<MaterialSymbol name="public" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>

    <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>Data Management</Text>
    <Card>
      <SelectionRow label="Export data" onPress={props.management.openExport} disabled={!props.management.canOpen || props.visible}
        leading={<MaterialSymbol name="notes" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      <SelectionRow label="Import data" onPress={props.management.openImport} disabled={!props.management.canOpen || props.visible} separator
        leading={<MaterialSymbol name="checkbook" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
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
        leading={<MaterialSymbol name="backspace" size={iconTokens.settingsRow} color={colors.destructive} />} />
      <SelectionRow label="Complete reset" tone="destructive" onPress={props.management.openAppReset} disabled={!props.management.canOpen || props.visible} separator
        accessibilityHint="Execution unavailable. Opens reset information."
        leading={<MaterialSymbol name="delete" size={iconTokens.settingsRow} color={colors.destructive} />} />
    </Card>
    <Text style={[styles.body, fontStyle('400'), { color: colors.textSecondary }]}>Restore replacement and reset remain unavailable.</Text>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
