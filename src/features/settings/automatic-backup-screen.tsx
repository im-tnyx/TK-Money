import { Text, StyleSheet, View } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { InputField } from '../../shared/ui/input-field';
import { PasswordField } from '../../shared/ui/password-field';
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
  const sheetTitle = p.sheet === 'security' ? 'Backup encryption' : p.visible ? 'Create password' : p.sheet === 'cloud-destination' ? 'Backup location'
    : p.sheet === 'frequency' ? 'Auto backup'
    : p.sheet === 'manage' ? 'Manage backups' : p.sheet === 'copy' ? 'Save encrypted copy' : p.sheet === 'retention' ? 'Keep last backups' : 'Backup';
  return <SettingsScaffold title="Backup" onBack={p.back}
    overlay={<BottomSheet visible={p.visible || p.sheet !== null} title={sheetTitle} backdropLabel="Close backup sheet"
      dismissLabel={p.visible ? (p.sheet === 'security' ? 'Back' : 'Cancel') : p.sheet === 'copy' || p.sheet === 'retention' ? 'Back' : 'Close'}
      onDismiss={p.sheet === 'copy' || p.sheet === 'retention' ? p.returnToManage : p.dismiss} reduceMotion={p.reduceMotion}
      dismissDisabled={p.controlsBusy} keyboardAvoiding
      footer={p.sheet === 'security' ? <Button
        label={p.encryptionSuccess ? 'Done' : p.isEncryptionSetup ? 'Turn on' : p.previewEncryptionOn ? 'Turn off' : 'Create password'}
        onPress={p.encryptionSuccess ? p.dismiss : p.isEncryptionSetup ? p.confirmEncryptionPreview : p.previewEncryptionOn ? p.turnOffEncryptionPreview : p.startSecurityPassword}
        tone={!p.encryptionSuccess && !p.isEncryptionSetup && p.previewEncryptionOn ? 'destructive' : 'accent'}
        disabled={p.encryptionSuccess ? p.controlsBusy : p.isEncryptionSetup ? !p.canConfirmEncryption : !p.canStartEncryption} width="full" />
        : p.visible ? <Button label="Create encrypted backup" onPress={p.submit} disabled={!p.canSubmit} width="full" />
        : p.sheet === 'copy' ? <Button label={p.management.copyConfirmed ? 'Done' : 'Choose folder & save copy'}
          onPress={p.management.copyConfirmed ? p.returnToManage : p.management.copyBackup}
          disabled={p.controlsBusy || (!p.management.copyConfirmed && !p.management.canPreview)} width="full" /> : undefined}>
      {p.sheet === 'security' && p.encryptionSuccess ? <>
        <View style={styles.encryptionIntro}>
          <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} />
          </View>
          <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }]}>Encryption is on</Text>
          <Text accessibilityLiveRegion="polite" style={[typographyTokens.body, fontStyle('400'), styles.centered, { color: colors.textPrimary }]}>Password setup completed in the UI preview.</Text>
          <Text style={body}>No real encryption setting or password is saved.</Text>
        </View>
      </> : p.visible ? <>
        {p.isEncryptionSetup && <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }]}>Create password</Text>}
        <Text style={primary}>{p.isEncryptionSetup ? 'Create and confirm a test password to enable encryption in this UI preview. Do not use a real password.' : 'Create a password for this backup. You will need the same password to restore it. Prefer several unrelated words and never reuse an important account password.'}</Text>
        <Text style={primary}>Password</Text>
        <PasswordField accessibilityLabel="Backup password" placeholder="Enter password" secureTextEntry={!p.showPassword}
          maxLength={256} disabled={p.controlsBusy} value={p.password} onChangeText={p.setPassword} onToggleVisibility={p.togglePasswordVisibility}
          visibilityToggleDisabled={p.activePasswordField !== 'password'} onFocus={() => p.focusPasswordField('password')} onBlur={() => p.blurPasswordField('password')} />
        <Text style={primary}>Confirm password</Text>
        <PasswordField accessibilityLabel="Confirm backup password" placeholder="Confirm password" secureTextEntry={!p.showConfirmation}
          maxLength={256} disabled={p.controlsBusy} value={p.confirmation} onChangeText={p.setConfirmation} onToggleVisibility={p.toggleConfirmationVisibility}
          visibilityToggleDisabled={p.activePasswordField !== 'confirmation'} onFocus={() => p.focusPasswordField('confirmation')} onBlur={() => p.blurPasswordField('confirmation')} />
        <Text accessibilityLiveRegion="polite" style={body}>{p.passwordHint}</Text>
        <Text style={body}>{p.isEncryptionSetup ? 'UI preview only. The test password is discarded on confirmation or dismissal. No backup or encryption key is created.' : 'A lost password cannot be recovered. Your password is not saved; you will enter a password for each backup. Private backups may be lost on uninstall or device loss. Keep an encrypted portable copy and its password separately.'}</Text>
      </> : p.sheet === 'cloud-destination' ? <>
        <SelectionRow label="None" value="Selected" showChevron={false} onPress={p.chooseNoCloud} disabled={p.controlsBusy}
          leading={<MaterialSymbol name="check" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
        {p.providerOptions.map(option => <SelectionRow key={option.value} label={option.label} value="Unavailable"
          disabled showChevron={false} leading={<MaterialSymbol name="public" size={iconTokens.settingsRow} color={colors.textSecondary} />} separator />)}
        <Text style={body}>Choose where to store your cloud backups. Cloud connection is not available in this build. Local backups are managed separately.</Text>
      </> : p.sheet === 'frequency' ? <>
        <SelectionRow label="Off" value="Current status" showChevron={false} onPress={p.dismiss} />
        {p.scheduleOptions.map(option => <SelectionRow key={option.value} label={option.label} separator
          value={p.automatic.settings.schedule === option.value ? 'Preferred' : undefined}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseSchedule(option.value)} />)}
        <Text style={body}>Frequency is a saved preference. Automatic backup remains Off until secure cloud setup is verified; no upload or scheduling is active.</Text>
      </> : p.sheet === 'security' ? <>
        <View style={styles.encryptionIntro}>
          <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.textPrimary} />
          </View>
          <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }]}>{p.previewEncryptionOn ? 'Backup encryption is on' : 'Protect your backups'}</Text>
          <Text style={[typographyTokens.body, fontStyle('400'), styles.centered, { color: colors.textPrimary }]}>{p.previewEncryptionOn ? 'Password setup completed in the UI preview.' : 'Create a password to turn on backup encryption. You will need it to restore your data.'}</Text>
        </View>
        <Card layout="content">
          <View style={styles.encryptionIntro}>
            <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), styles.centered, { color: colors.destructive }]}>Keep your password safe</Text>
            <Text style={[typographyTokens.body, fontStyle('400'), styles.centered, { color: colors.textPrimary }]}>If you forget your password, TK Money cannot recover your encrypted backup.</Text>
          </View>
        </Card>
        <Text style={body}>UI preview only. No real encryption setting or password is saved. Manual backup encryption cannot be turned off in this build.</Text>
        {!p.encryptionPreview && <Text style={body}>Password setup is not available outside the admitted test runtime.</Text>}
      </> : p.sheet === 'manage' ? <>
        <Text style={body}>{p.inventorySummary}</Text>
        {p.managedFiles.map(file => <Card key={file.id}>
          <SelectionRow label={file.title} subtitle={file.subtitle} showChevron={false}
            trailing={<View style={styles.fileActions}>
              <Button iconOnly variant="ghost" tone="neutral" accessibilityLabel={'Save encrypted copy of ' + file.title}
                icon={({ color, size }) => <MaterialSymbol name="save" size={size} color={color} />}
                disabled={!file.canCopy} onPress={() => p.openCopy(file.id)} />
              <Button iconOnly variant="ghost" tone="destructive" accessibilityLabel={'Delete backup unavailable: ' + file.title}
                icon={({ color, size }) => <MaterialSymbol name="delete" size={size} color={color} />}
                disabled onPress={() => {}} />
            </View>} />
        </Card>)}
        <Text style={body}>Saved files are not trusted until authenticated. Deletion is unavailable; existing backups are preserved.</Text>
        <Card>
          <SelectionRow label="Keep last backups" value={p.automatic.ready ? String(p.automatic.settings.retention) : 'Unavailable'}
            onPress={() => p.openSheet('retention')} disabled={!p.canChoosePreferences} />
        </Card>
        <Text style={body}>Retention is a preference only. Existing backups will not be deleted automatically.</Text>
        {p.automatic.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.automatic.error}</Text>}
        <SelectionRow label="Refresh backups" onPress={p.inspect} disabled={p.controlsBusy} />
      </> : p.sheet === 'retention' ? <>
        {([7, 15, 30] as const).map((value, index) => <SelectionRow key={value} label={value + ' backups'} separator={index > 0}
          value={p.automatic.settings.retention === value ? 'Preferred' : undefined}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseRetention(value)} />)}
        <Text style={body}>Retention is a preference only. Existing backups will not be deleted automatically.</Text>
      </> : p.sheet === 'copy' ? <>
        <Text style={primary}>Enter the original password to authenticate this backup before saving an encrypted portable copy. The original file is preserved.</Text>
        {!p.management.copyConfirmed && <InputField accessibilityLabel="Original backup password" placeholder="Backup password"
          secureTextEntry autoCapitalize="none" autoCorrect={false} disabled={p.controlsBusy} maxLength={256}
          value={p.management.password} onChangeText={p.management.setPassword} variant="outline" padding="inset" />}
        {p.management.state.busy && <Text accessibilityLiveRegion="polite" style={body}>{p.management.state.phase}</Text>}
        {p.management.copyConfirmed && <Text accessibilityLiveRegion="polite" style={body}>Encrypted backup copy verified. Keep the password separately.</Text>}
        {p.management.state.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.management.state.error}</Text>}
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
    <Text style={body}>Keep an encrypted backup of your financial data and supported app settings on this device. Private backups may be lost if you uninstall the app or lose your device.</Text>
    <Card>
      <Button label="Back up now" onPress={p.openPassword} disabled={!p.canCreate} width="full" variant="ghost" />
    </Card>
    <Text style={body}>Back up now creates a local copy only. It does not enable cloud backup.</Text>

    <Text accessibilityRole="header" style={heading}>Backup settings</Text>
    <Card>
      <SelectionRow label="Backup location" value={p.cloudLocation} onPress={() => p.openSheet('cloud-destination')} disabled={p.controlsBusy} />
      <SelectionRow label="Auto backup" value={p.automatic.status}
        onPress={() => p.openSheet('frequency')} disabled={!p.canChoosePreferences} separator />
      <SelectionRow label="Backup encryption" value={p.previewEncryptionOn ? "On" : "Off"} subtitle={p.encryptionPreview ? "UI preview" : undefined} onPress={() => p.openSheet('security')} disabled={p.controlsBusy} separator />
    </Card>
    <Text style={body}>Manual backups are always encrypted in this build. Password setup is a UI preview; automatic backup requires secure setup.</Text>

    <Text accessibilityRole="header" style={heading}>Local backup</Text>
    <Card>
      <SelectionRow label="Manage backups" onPress={() => p.openSheet('manage')} disabled={p.controlsBusy}
        leading={<MaterialSymbol name="schedule" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
    </Card>
    {/** Status updates stay below the primary controls so their positions do not jump. */}
    {p.state.busy ? <Text accessibilityLiveRegion="polite" style={body}>{p.state.phase}</Text>
      : p.state.error ? <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.state.receipt
        ? 'Backup verified at creation. History could not be refreshed. Open Storage information to retry.'
        : 'Backup unavailable or not confirmed. Close account editors, finish pending recovery and refresh Storage information to retry.'}</Text>
      : p.state.receipt ? <Text accessibilityLiveRegion="polite" style={body}>Backup created and verified at creation.</Text>
      : p.state.availability.status !== 'ready' ? <Text style={body}>Backup unavailable. Open Storage information to check availability.</Text> : null}
    {p.automatic.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{p.automatic.error}</Text>}
  </SettingsScaffold>;
}
const styles = StyleSheet.create({
  encryptionIntro: { alignItems: 'center', gap: spacing.md },
  centered: { textAlign: 'center' },
  fileActions: { flexDirection: 'row', alignItems: 'center' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryDetails: { flex: 1, minWidth: 0, gap: settingsLayoutTokens.messageGap },
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
