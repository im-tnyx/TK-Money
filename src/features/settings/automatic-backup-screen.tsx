import { ActivityIndicator, Text, StyleSheet, View } from 'react-native';
import { SettingsScaffold } from './settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { OptionRow } from '../../shared/ui/option-row';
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
  const sheetBody = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const primary = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const fieldLabel = [typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }];
  const formSheet = p.sheet === 'security' || p.sheet === 'copy';
  const sheetTitle = p.sheet === 'security' ? 'Backup encryption' : p.sheet === 'cloud-destination' ? 'Backup location'
    : p.sheet === 'frequency' ? 'Auto backup'
    : p.sheet === 'manage' ? 'Manage backups' : p.sheet === 'copy' ? 'Save encrypted copy' : p.sheet === 'retention' ? 'Keep last backups' : 'Backup';
  return <SettingsScaffold title="Backup" onBack={p.back}
    overlay={<BottomSheet visible={p.visible || p.sheet !== null} title={sheetTitle} backdropLabel="Close backup sheet"
      dismissLabel={p.visible || p.sheet === 'copy' || p.sheet === 'retention' ? 'Back' : p.sheet === 'security' && !p.encryptionSuccess ? 'Cancel' : 'Done'}
      onDismiss={p.dismiss} onPressDismiss={p.pressDismiss} reduceMotion={p.reduceMotion}
      dismissDisabled={p.controlsBusy} keyboardAvoiding headerGap="compact"
      contentGap={formSheet ? 'roomy' : 'standard'} actionPresentation={formSheet ? 'ghost' : 'end'}
      footerSpacing={formSheet ? 'roomy' : 'standard'}
      footer={p.sheet === 'security' ? <Button
        label={p.encryptionSuccess ? 'Done' : p.isEncryptionSetup ? 'Turn on' : p.previewEncryptionOn ? 'Turn off' : 'Create password'}
        onPress={p.encryptionSuccess ? p.pressDismiss : p.isEncryptionSetup ? p.confirmEncryptionPreview : p.previewEncryptionOn ? p.turnOffEncryptionPreview : p.startSecurityPassword}
        tone={!p.encryptionSuccess && !p.isEncryptionSetup && p.previewEncryptionOn ? 'destructive' : 'accent'}
        disabled={p.encryptionSuccess ? p.controlsBusy : p.isEncryptionSetup ? !p.canConfirmEncryption : !p.canStartEncryption} width="full" />
        : p.sheet === 'copy' ? <Button label={p.management.copyConfirmed ? 'Done' : 'Choose folder & save copy'}
          onPress={p.management.copyConfirmed ? p.pressDismiss : p.management.copyBackup}
          disabled={p.controlsBusy || (!p.management.copyConfirmed && !p.management.canPreview)} width="full" /> : undefined}>
      {p.sheet === 'security' && p.encryptionSuccess ? <>
        <View style={styles.encryptionIntro}>
          <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} />
          </View>
          <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }]}>Encryption is on</Text>
          <Text accessibilityLiveRegion="polite" style={[typographyTokens.body, fontStyle('400'), styles.centered, { color: colors.textPrimary }]}>Password setup completed in the UI preview.</Text>
          <Text style={sheetBody}>No real encryption setting or password is saved.</Text>
        </View>
      </> : p.isEncryptionSetup ? <>
        <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }]}>Create password</Text>
        <Text style={primary}>Create and confirm a test password to enable encryption in this UI preview. Do not use a real password.</Text>
        <Text style={fieldLabel}>Password</Text>
        <PasswordField accessibilityLabel="Backup password" placeholder="Enter password" secureTextEntry={!p.showPassword}
          maxLength={256} disabled={p.controlsBusy} value={p.password} onChangeText={p.setPassword} onToggleVisibility={p.togglePasswordVisibility}
          visibilityToggleDisabled={p.activePasswordField !== 'password'} onFocus={() => p.focusPasswordField('password')} onBlur={() => p.blurPasswordField('password')} />
        <Text style={fieldLabel}>Confirm password</Text>
        <PasswordField accessibilityLabel="Confirm backup password" placeholder="Confirm password" secureTextEntry={!p.showConfirmation}
          maxLength={256} disabled={p.controlsBusy} value={p.confirmation} onChangeText={p.setConfirmation} onToggleVisibility={p.toggleConfirmationVisibility}
          visibilityToggleDisabled={p.activePasswordField !== 'confirmation'} onFocus={() => p.focusPasswordField('confirmation')} onBlur={() => p.blurPasswordField('confirmation')} />
        <Text accessibilityLiveRegion="polite" style={sheetBody}>{p.passwordHint}</Text>
        <Text style={sheetBody}>UI preview only. The test password is discarded on confirmation or dismissal. No backup or encryption key is created.</Text>
      </> : p.sheet === 'cloud-destination' ? <>
        <Card>
        <SelectionRow label="None" onPress={p.chooseNoCloud} disabled={p.controlsBusy} accessibilityLabel="None, selected"
          leading={<MaterialSymbol name="cloud_off" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
        {p.providerOptions.map(option => <SelectionRow key={option.value} label={option.label} accessibilityLabel={option.label + ', unavailable'}
          disabled onPress={() => {}} leading={<MaterialSymbol name={option.value === 'google-drive' ? 'add_to_drive' : 'cloud_upload'} size={iconTokens.settingsRow} color={colors.textSecondary} />} separator />)}
        </Card>
        <Text style={sheetBody}>Choose where to store your cloud backups. Cloud connection is not available in this build. Local backups are managed separately.</Text>
      </> : p.sheet === 'frequency' ? <>
        <Text style={fieldLabel}>Current status</Text>
        <OptionRow profile="emphasis" label="Off" selected disabled={p.controlsBusy} onPress={p.pressDismiss} />
        <Text style={fieldLabel}>Preferred frequency</Text>
        {p.scheduleOptions.map(option => <OptionRow profile="emphasis" key={option.value} label={option.label}
          selected={p.automatic.ready && p.automatic.settings.schedule === option.value}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseSchedule(option.value)} />)}
        <Text style={sheetBody}>Frequency is a saved preference. Automatic backup remains Off until secure cloud setup is verified; no upload or scheduling is active.</Text>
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
        <Text style={sheetBody}>UI preview only. No real encryption setting or password is saved. Existing encrypted backup files are unchanged.</Text>
        {!p.encryptionPreview && <Text style={sheetBody}>Password setup is not available outside the admitted test runtime.</Text>}
      </> : p.sheet === 'manage' ? <>
        <Text style={sheetBody}>{p.inventorySummary}</Text>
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
        <Text style={sheetBody}>Saved files are not trusted until authenticated. Deletion is unavailable; existing backups are preserved.</Text>
        <Card>
          <SelectionRow label="Keep last backups" value={p.automatic.ready ? String(p.automatic.settings.retention) : 'Unavailable'}
            onPress={() => p.openSheet('retention')} disabled={!p.canChoosePreferences} />
        </Card>
        <Text style={sheetBody}>Retention is a preference only. Existing backups will not be deleted automatically.</Text>
        {p.automatic.error && <Text accessibilityRole="alert" style={[sheetBody, { color: colors.destructive }]}>{p.automatic.error}</Text>}
        <Card><SelectionRow label="Refresh backups" onPress={p.inspect} disabled={p.controlsBusy} /></Card>
      </> : p.sheet === 'retention' ? <>
        {([7, 15, 30] as const).map(value => <OptionRow profile="emphasis" key={value} label={value + ' backups'}
          selected={p.automatic.ready && p.automatic.settings.retention === value}
          disabled={!p.canChoosePreferences} onPress={() => p.chooseRetention(value)} />)}
        <Text style={sheetBody}>Retention is a preference only. Existing backups will not be deleted automatically.</Text>
      </> : p.sheet === 'copy' ? <>
        <Text style={primary}>Enter the original password to authenticate this backup before saving an encrypted portable copy. The original file is preserved.</Text>
        {!p.management.copyConfirmed && <PasswordField accessibilityLabel="Original backup password" placeholder="Backup password"
          secureTextEntry={!p.management.showPassword} disabled={p.controlsBusy} maxLength={256}
          value={p.management.password} onChangeText={p.management.setPassword}
          visibilityToggleDisabled={!p.management.passwordFocused} onFocus={p.management.focusPassword} onBlur={p.management.blurPassword}
          onToggleVisibility={p.management.togglePasswordVisibility} />}
        {p.management.state.busy && <Text accessibilityLiveRegion="polite" style={sheetBody}>{p.management.state.phase}</Text>}
        {p.management.copyConfirmed && <Text accessibilityLiveRegion="polite" style={sheetBody}>Encrypted backup copy verified. Keep the password separately.</Text>}
        {p.management.state.error && <Text accessibilityRole="alert" style={[sheetBody, { color: colors.destructive }]}>{p.management.state.error}</Text>}
      </> : null}
    </BottomSheet>}>
    <Card layout="content">
      <View style={styles.summaryRow}>
        <View style={styles.summaryIcon} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <MaterialSymbol name={p.backupSummaryIcon} size={iconTokens.backupSummary} color={colors.textPrimary} />
          {p.backupPreviewRunning && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cloudSpinner]}>
            <ActivityIndicator color={colors.textPrimary} size="small" />
          </View>}
        </View>
        <View style={styles.summaryDetails}>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>Last backup: {p.lastBackup}</Text>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>Backup size: {p.backupSize}</Text>
        </View>
      </View>
    </Card>
    <Text style={body}>Keep an encrypted backup of your financial data and supported app settings on this device. Private backups may be lost on uninstall or device loss.</Text>
    <Card>
      <Button label="Back up now" loadingLabel="Backing up..." loading={p.backupPreviewRunning}
        onPress={p.startBackupPreview} disabled={!p.canPreviewBackup} width="full" variant="ghost" />
    </Card>
    <Text accessibilityLiveRegion="polite" style={body}>{p.backupPreviewStatus}</Text>

    <Text accessibilityRole="header" style={heading}>Backup settings</Text>
    <Card>
      <SelectionRow label="Backup location" value={p.cloudLocation} onPress={() => p.openSheet('cloud-destination')} disabled={p.controlsBusy} />
      <SelectionRow label="Auto backup" value={p.automatic.status}
        onPress={() => p.openSheet('frequency')} disabled={!p.canChoosePreferences} separator />
      <SelectionRow label="Backup encryption" value={p.previewEncryptionOn ? "On" : "Off"} subtitle={p.encryptionPreview ? "UI preview" : undefined} onPress={() => p.openSheet('security')} disabled={p.controlsBusy} separator />
    </Card>
    <Text style={body}>Existing manual backups are encrypted. Backup creation and password setup are UI previews; automatic backup requires secure setup.</Text>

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
  summaryIcon: { alignItems: 'center', justifyContent: 'center' },
  cloudSpinner: { alignItems: 'center', justifyContent: 'center' },
  summaryDetails: { flex: 1, minWidth: 0, gap: settingsLayoutTokens.messageGap },
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  body: { ...typographyTokens.secondary, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
