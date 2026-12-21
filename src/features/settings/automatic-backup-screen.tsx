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
    overlay={<BottomSheet visible={p.sheet !== null} title={sheetTitle} backdropLabel="Close backup sheet"
      dismissLabel={p.sheet === 'copy' || p.sheet === 'retention' ? 'Back' : 'Done'}
      onDismiss={p.dismiss} onPressDismiss={p.pressDismiss} reduceMotion={p.reduceMotion}
      dismissDisabled={p.controlsBusy} keyboardAvoiding headerGap="compact"
      contentGap={formSheet ? 'roomy' : 'standard'} actionPresentation={formSheet ? 'ghost' : 'end'}
      footerSpacing={formSheet ? 'roomy' : 'standard'}
      footer={p.sheet === 'security' ? <Button label="Create password" onPress={() => {}} disabled width="full" />
        : p.sheet === 'copy' ? <Button label={p.management.copyConfirmed ? 'Done' : 'Choose folder & save copy'}
          onPress={p.management.copyConfirmed ? p.pressDismiss : p.management.copyBackup}
          disabled={p.controlsBusy || (!p.management.copyConfirmed && !p.management.canPreview)} width="full" /> : undefined}>
      {p.sheet === 'cloud-destination' ? <>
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
          <Text accessibilityRole="header" style={[typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }]}>Protect your backups</Text>
          <Text style={[typographyTokens.body, fontStyle('400'), styles.centered, { color: colors.textPrimary }]}>Password enrollment requires protected key custody and portable recovery before it can be enabled.</Text>
        </View>
        <Card layout="content">
          <View style={styles.encryptionIntro}>
            <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), styles.centered, { color: colors.destructive }]}>Keep your recovery details safe</Text>
            <Text style={[typographyTokens.body, fontStyle('400'), styles.centered, { color: colors.textPrimary }]}>Existing v1 backups need their original password. Future backups will need a verified recovery path.</Text>
          </View>
        </Card>
        <Text style={sheetBody}>Encryption enrollment is unavailable. Existing encrypted backup files are unchanged.</Text>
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
          {p.cloudBackupBusy && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cloudSpinner]}>
            <ActivityIndicator color={colors.textPrimary} size="small" />
          </View>}
        </View>
        <View style={styles.summaryDetails}>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>Last backup: {p.lastBackup}</Text>
          <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>Backup size: {p.backupSize}</Text>
        </View>
      </View>
    </Card>
    <Text style={body}>Keep an encrypted backup of your financial data and supported app settings in a verified cloud account. Private local files may be lost on uninstall or device loss.</Text>
    <Card>
      <Button label="Back up now" loadingLabel="Backing up..." loading={p.cloudBackupBusy}
        onPress={p.startBackup} disabled={!p.canBackUpNow} width="full" variant="ghost" />
    </Card>
    <Text accessibilityLiveRegion="polite" style={body}>{p.backupStatus}</Text>

    <Text accessibilityRole="header" style={heading}>Backup settings</Text>
    <Card>
      <SelectionRow label="Backup location" value={p.cloudLocation} onPress={() => p.openSheet('cloud-destination')} disabled={p.controlsBusy} />
      <SelectionRow label="Auto backup" value={p.automatic.status}
        onPress={() => p.openSheet('frequency')} disabled={!p.canChoosePreferences} separator />
      <SelectionRow label="Backup encryption" value={p.encryptionOn ? "On" : "Off"} subtitle="Unavailable" onPress={() => p.openSheet('security')} disabled={p.controlsBusy} separator />
    </Card>
    <Text style={body}>Existing manual backups are encrypted. Cloud backup and password enrollment remain unavailable until secure setup and recovery are verified.</Text>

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
      : p.state.receipt ? <Text accessibilityLiveRegion="polite" style={body}>Local encrypted backup verified at creation. Cloud backup not confirmed.</Text>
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
