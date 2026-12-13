import { Text, StyleSheet, View } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { InputField } from '../../shared/ui/input-field';
import { ToggleIndicator } from '../../shared/ui/toggle';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, typographyTokens, settingsLayoutTokens, spacing } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';

type Props = ReturnType<typeof useDataBackup>;

// The existing automatic-backup route now hosts the unified manual and automatic screen.
export function ManageBackupScreen(p: Props) {
  const { colors, fontStyle } = useAppTheme();
  const heading = [styles.heading, fontStyle('700'), { color: colors.textSecondary }];
  const body = [styles.body, fontStyle('400'), { color: colors.textSecondary }];
  const primary = [styles.body, fontStyle('400'), { color: colors.textPrimary }];
  const sheetTitle = p.visible ? 'Back up' : p.sheet === 'manual-destination' ? 'Backup data to...'
    : p.sheet === 'automatic-destination' ? 'Backup destination' : p.sheet === 'frequency' ? 'Auto backup'
    : p.sheet === 'retention' ? 'Keep last backups' : p.sheet === 'security' ? 'Backup encryption' : 'Backup options';
  return <SettingsScaffold title="Manage Backup" onBack={p.back}
    rightAction={{ label: 'Options', onPress: () => p.openSheet('options'), disabled: p.controlsBusy }}
    overlay={<BottomSheet visible={p.visible || p.sheet !== null} title={sheetTitle} backdropLabel="Close backup options"
      dismissLabel={p.visible ? 'Cancel' : 'Close'} onDismiss={p.dismiss} reduceMotion={p.reduceMotion}
      dismissDisabled={p.controlsBusy} keyboardAvoiding={p.visible}
      footer={p.visible ? <Button label="Create encrypted backup" onPress={p.submit} disabled={!p.canSubmit} width="full" /> : undefined}>
      {p.visible ? <>
        <Text style={primary}>Use 12–256 characters. Prefer several unrelated words. A lost password cannot be recovered. Never reuse an important account password.</Text>
        <InputField accessibilityLabel="Backup password" placeholder="Backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
          maxLength={256} value={p.password} onChangeText={p.setPassword} variant="outline" padding="inset" />
        <InputField accessibilityLabel="Confirm backup password" placeholder="Confirm backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
          maxLength={256} value={p.confirmation} onChangeText={p.setConfirmation} variant="outline" padding="inset" />
        <Text style={body}>Private backups may be lost on uninstall or device loss. Keep an encrypted portable copy and its password separately.</Text>
      </> : p.sheet === 'manual-destination' ? <>
        <SelectionRow label="Local Storage" subtitle="This device" value="Selected" onPress={p.chooseLocal} disabled={p.controlsBusy}
          leading={<MaterialSymbol name="save" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
        {p.providerOptions.map(option => <SelectionRow key={option.value} label={option.label} value="Unavailable"
          disabled showChevron={false} leading={<MaterialSymbol name="public" size={iconTokens.settingsRow} color={colors.textSecondary} />} separator />)}
        <Text style={body}>Direct cloud backup is unavailable. Create a local encrypted backup first; use Backup history to save a portable copy.</Text>
      </> : p.sheet === 'automatic-destination' ? <>
        {p.providerOptions.map((option, index) => <SelectionRow key={option.value} label={option.label} subtitle="Not connected"
          value={p.automatic.settings.destination === option.value ? 'Preferred' : undefined} separator={index > 0}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseProvider(option.value)}
          leading={<MaterialSymbol name="public" size={iconTokens.settingsRow} color={colors.textPrimary} />} />)}
        <Text style={body}>Select a preferred provider only. No account is connected or upload enabled.</Text>
      </> : p.sheet === 'frequency' ? <>
        <SelectionRow label="Off" value="Current status" showChevron={false} onPress={p.dismiss} />
        {p.scheduleOptions.map(option => <SelectionRow key={option.value} label={option.label} separator
          value={p.automatic.settings.schedule === option.value ? 'Preferred' : undefined}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseSchedule(option.value)} />)}
        <Text style={body}>Frequency is a saved preference. Automatic backup remains Off until secure cloud setup is verified.</Text>
      </> : p.sheet === 'retention' ? <>
        {([7, 15, 30] as const).map((value, index) => <SelectionRow key={value} label={value + ' backups'} separator={index > 0}
          value={p.automatic.settings.retention === value ? 'Preferred' : undefined}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseRetention(value)} />)}
        <Text style={body}>Retention is a preference only. Existing backups will not be deleted.</Text>
      </> : p.sheet === 'security' ? <>
        <SelectionRow label="Backup encryption" value="Required" showChevron={false}
          leading={<MaterialSymbol name="check" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
        <Text style={primary}>Manual backups are password-protected and encrypted. Encryption cannot be turned off. Keep the password separately; a lost password cannot be recovered.</Text>
        <Text style={body}>Automatic backup requires separate protected, recoverable encryption. Your manual backup password is never stored or reused.</Text>
      </> : p.sheet === 'options' ? <>
        <SelectionRow label="Backup history" onPress={p.openHistoryFromSheet} />
        <SelectionRow label="Backup encryption" onPress={() => p.openSheet('security')} separator />
        <SelectionRow label="Storage information" onPress={p.openStorageFromSheet} separator />
      </> : null}
    </BottomSheet>}>
    <Card layout="content">
      <View style={styles.summaryRow}>
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <MaterialSymbol name="autorenew" size={iconTokens.emptyState} color={colors.textPrimary} />
        </View>
        <View style={styles.summaryDetails}>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>Last backup: {p.lastBackup}</Text>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>Backup size: {p.backupSize}</Text>
        </View>
      </View>
    </Card>
    <Text style={body}>Keep an encrypted backup of your financial data and supported app settings. Private backups may be lost if you uninstall the app or lose your device.</Text>
    <Card>
      <SelectionRow label="Backup location" value={p.manualLocation} onPress={() => p.openSheet('manual-destination')} disabled={p.controlsBusy} />
    </Card>
    <Card>
      <Button label="Back up now" onPress={p.openPassword} disabled={!p.canCreate} width="full" variant="ghost" />
    </Card>
    {p.state.busy ? <Text accessibilityLiveRegion="polite" style={body}>{p.state.phase}</Text>
      : p.state.error ? <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.state.receipt
        ? 'Backup verified at creation. History could not be refreshed. Open Storage information to retry.'
        : 'Backup unavailable or not confirmed. Close account editors, finish pending recovery and refresh Storage information to retry.'}</Text>
      : p.state.receipt ? <Text accessibilityLiveRegion="polite" style={body}>Backup created and verified at creation.</Text>
      : p.state.availability.status !== 'ready' ? <Text style={body}>Backup unavailable. Open Storage information to check availability.</Text> : null}

    <Text accessibilityRole="header" style={heading}>Automatic Backup</Text>
    <Card>
      <SelectionRow label="Backup destination" value={p.destinationLabel} accessibilityHint="Preferred automatic backup provider" onPress={() => p.openSheet('automatic-destination')} disabled={!p.canChoosePreferences} />
      <SelectionRow label="Auto backup" value={p.automatic.status} subtitle={p.automatic.ready ? 'Preferred frequency: ' + p.preferredSchedule : undefined}
        onPress={() => p.openSheet('frequency')} disabled={!p.canChoosePreferences} separator />
      <SelectionRow label="Wi-Fi only" accessibilityRole="switch" checked={p.automatic.settings.wifiOnly}
        trailing={<ToggleIndicator value={p.automatic.settings.wifiOnly} />} disabled={!p.canChoosePreferences} onPress={p.automatic.wifi} separator />
      <SelectionRow label="Keep last backups" value={p.automatic.ready ? String(p.automatic.settings.retention) : 'Unavailable'}
        onPress={() => p.openSheet('retention')} disabled={!p.canChoosePreferences} separator />
    </Card>
    <Text style={body}>Cloud backup is not connected. Preferences can be saved while Off; no upload, scheduling or automatic deletion is active.</Text>
    {p.automatic.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.automatic.error}</Text>}

    <Text accessibilityRole="header" style={heading}>Security</Text>
    <Card>
      <SelectionRow label="Backup encryption" value="Required" onPress={() => p.openSheet('security')} disabled={p.controlsBusy}
        leading={<MaterialSymbol name="check" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
    <Text style={body}>Your manual backups are always encrypted. Keep your password safe.</Text>
    <Text accessibilityRole="header" style={heading}>Manage</Text>
    <Card>
      <SelectionRow label="Backup history" onPress={p.openHistory} disabled={p.controlsBusy}
        leading={<MaterialSymbol name="schedule" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryDetails: { flex: 1, minWidth: 0, gap: settingsLayoutTokens.messageGap },
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
