import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
test('Data & Backup preserves sibling navigation and explicit native maintenance safety gates', () => {
  const more = read('src/features/settings/more-screen.tsx');
  assert.ok(more.indexOf('label="Data & Backup"') > more.indexOf('label="App settings"'));
  assert.match(read('src/features/settings/use-more-screen.ts'), /router.push\('\/\(tabs\)\/more\/data-backup'\)/);
  const screen = read('src/features/settings/data-backup-screen.tsx');
  for (const label of ['Backup', 'Restore', 'Export data', 'Import data', 'Storage information', 'Reset contents only', 'Complete reset']) {
    assert.ok(screen.includes('label="' + label + '"'));
  }
  assert.match(screen, /Restore replacement and reset remain unavailable/);
  assert.match(screen, /Execution unavailable/);
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  assert.doesNotMatch(sheet, /Type RESTORE|Type RESET/);
  assert.doesNotMatch(sheet, /Back up & reset|Reset without backup/);
  assert.match(sheet, /unencrypted, sensitive financial records/);
  const management = read('src/features/settings/use-data-management.ts');
  assert.match(management, /canExecute: false, canBackUpReset: false/);
  const nativeManagement = read('src/platform/backup/native-data-management.ts');
  assert.match(nativeManagement, /openDatabaseAsync\(':memory:'/);
  assert.match(read('src/platform/backup/portable-files.ts'), /Directory.pickDirectoryAsync\(\)/);
  assert.match(read('src/platform/backup/portable-files.ts'), /overwrite: false/);
  assert.doesNotMatch(nativeManagement, /applyOnce|replaceV11FinancialImage|AsyncStorage.clear|cancelAll/);
  const backup = read('src/features/settings/automatic-backup-screen.tsx');
  assert.match(backup, /<PasswordField accessibilityLabel="Original backup password"/);
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.match(controller, /const canPreviewBackup = .*state.availability.status === 'ready'/);
  assert.doesNotMatch(controller, /session\.create\(/);
  assert.match(controller, /secrets.current = \{ password: '', confirmation: '' \}/);
  assert.match(backup, /TK Money cannot recover your encrypted backup/);
  assert.match(backup, /uninstall or device loss/);
  assert.match(screen, /tone="destructive"/);
  assert.match(read('src/shared/ui/input-field.tsx'), /secureTextEntry=\{secureTextEntry\}/);
});
test('native backup is scoped and uses only asynchronous native secure randomness', () => {
  const native = read('src/platform/backup/native-local-backup.ts');
  assert.match(native, /getRandomBytesAsync\(size\)/); assert.doesNotMatch(native, /Math\.random\(/);
  const files = read('src/platform/backup/local-backup-files.ts');
  assert.match(files, /verifyBackupDirectory\(admission, defaultDatabaseDirectory, Paths.document.uri\)/);
  assert.doesNotMatch(files, /\.delete\(|shareAsync|fetch\(/);
  const adapter = read('src/platform/backup/native-backup-file-adapter.ts');
  assert.match(adapter, /overwrite: false/);
  assert.match(adapter, /\.incomplete/);
  assert.match(adapter, /stage === 'incomplete'/);
  assert.match(adapter, /await temporary.write\(content\)/);
  assert.match(adapter, /await native.move\(source, target/);
  assert.match(files, /await new File\(directory, source\).move/);
  assert.match(native, /verifyBackupCryptoCapabilities\(random\)/);
  assert.match(native, /owner.subscribe\(session.invalidateAdmission\)/);
});

test('Manage Backup consolidates navigation, destination and automatic preferences without activating cloud', () => {
  const entry = read('src/features/settings/data-backup-screen.tsx');
  assert.match(entry, /label="Backup" onPress=\{props.openManageBackup\}/);
  assert.doesNotMatch(entry, /label="(?:Back up|Backup history|Automatic backup)"/);
  const route = read('src/app/(tabs)/more/automatic-backup.tsx');
  assert.match(route, /<ManageBackupScreen \{\.\.\.useDataBackup\('manage'\)\}/);
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  for (const label of ['Back up now', 'Backup location', 'Auto backup', 'Backup encryption', 'Manage backups']) {
    assert.ok(screen.includes('label="' + label + '"'), label);
  }
  assert.match(screen, /title="Backup"/);
  assert.match(screen, /p.sheet === 'cloud-destination' \? 'Backup location'/);
  assert.match(screen, /label="None"[^\n]*onPress=\{p.chooseNoCloud\}/);
  assert.match(screen, /accessibilityLabel=\{option.label \+ ', unavailable'\}\s+disabled onPress=\{\(\) => \{\}\}/);
  assert.match(screen, /Existing encrypted backup files are unchanged/);
  assert.match(screen, /no upload or scheduling is active/);
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.match(controller, /openManageBackup: \(\) => openDestination\(\(\) => router.push\('\/\(tabs\)\/more\/automatic-backup'\)\)/);
  assert.match(controller, /current.availability.status !== 'ready'/);
  assert.match(controller, /Platform.OS === 'ios'/);
  assert.match(controller, /usePreventRemove\(state.busy \|\| visible \|\| sheet !== null \|\| automatic.busy/);
  assert.match(controller, /receipt \? new Date\(receipt.createdAt\)/);
  assert.match(read('src/features/settings/use-automatic-backup.ts'), /enabled: false as const/);
});


test('Manage Backup uses a single passive summary card with a large decorative icon and stacked values', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const summaryStart = screen.lastIndexOf('<Card layout="content">', screen.indexOf('<View style={styles.summaryRow}>'));
  const summary = screen.slice(summaryStart, screen.indexOf('Keep an encrypted backup of your financial data'));
  assert.match(summary, /<View style=\{styles.summaryRow\}>/);
  assert.match(summary, /size=\{iconTokens.backupSummary\}/);
  assert.match(summary, /Last backup: \{p.lastBackup\}/);
  assert.match(summary, /Backup size: \{p.backupSize\}/);
  assert.doesNotMatch(summary, /Location:|backupLocation|manualLocation/);
  assert.doesNotMatch(summary, /<SelectionRow|separator|onPress=/);
  assert.match(screen, /summaryDetails: \{ flex: 1, minWidth: 0/);
});


test('Cloud backup location is independent of the existing local backup action', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  assert.match(screen, /label="Backup location" value=\{p.cloudLocation\} onPress=\{\(\) => p.openSheet\('cloud-destination'\)\}/);
  assert.match(screen, /label="Back up now" loadingLabel="Backing up\.\.\." loading=\{p.backupPreviewRunning\}/);
  assert.match(screen, /onPress=\{p.startBackupPreview\} disabled=\{!p.canPreviewBackup\}/);
  assert.match(screen, /label="None" onPress=\{p.chooseNoCloud\} disabled=\{p.controlsBusy\} accessibilityLabel="None, selected"/);
  assert.doesNotMatch(screen, /label="Local Storage"|label="Create local backup"/);
  assert.match(screen, /p.backupPreviewStatus/);
  assert.match(screen, />Local backup<\/Text>/);
  const controller = read('src/features/settings/use-data-backup.ts');
  const choose = controller.slice(controller.indexOf('chooseNoCloud: () =>'), controller.indexOf('startBackupPreview: () =>'));
  assert.match(choose, /sheet === 'cloud-destination'\) \{ tap\(\); setSheet\(null\)/);
  assert.doesNotMatch(choose, /setVisible\(true\)|session\.create/);
  assert.match(controller, /cloudLocation: 'None'/);
  assert.match(controller, /startBackupPreview: \(\) => \{/);
});


test('Backup groups settings and opens Manage backups inside its shared sheet', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const settings = screen.slice(screen.indexOf('>Backup settings</Text>'), screen.indexOf('Existing manual backups are encrypted.'));
  assert.match(settings, /<Card>[\s\S]*label="Backup location"[\s\S]*label="Auto backup"[\s\S]*label="Backup encryption"[\s\S]*<\/Card>/);
  assert.equal((settings.match(/<Card>/g) ?? []).length, 1);
  assert.doesNotMatch(screen, /label="(?:Backup destination|Wi-Fi only|Backup history)"/);
  assert.match(screen, /<Card>\s*<Button label="Back up now"[\s\S]*?<\/Card>/);
  assert.match(screen, /label="Manage backups" onPress=\{\(\) => p.openSheet\('manage'\)\}/);
  assert.match(screen, /p.sheet === 'manage' \? 'Manage backups'/);
  assert.match(screen, /p.managedFiles.map/);
  assert.match(screen, /label="Keep last backups"[\s\S]*?p.openSheet\('retention'\)/);
  assert.match(screen, /\(\[7, 15, 30\] as const\)/);
  assert.match(screen, /p.chooseRetention\(value\)/);
  assert.match(screen, /Existing backups will not be deleted automatically/);
  assert.match(screen, /tone="destructive" accessibilityLabel=\{'Delete backup unavailable:[\s\S]*?disabled onPress=\{\(\) => \{\}\}/);
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.doesNotMatch(controller, /'automatic-destination'|chooseProvider:|\/more\/backup-history/);
  assert.match(controller, /cloudLocation: 'None'/);
  assert.match(controller, /sheet === 'retention'\) \{ tap\(\); automatic.retention\(value\); setSheet\('manage'\)/);
  assert.match(controller, /inventoryReady = !!state.storage && !state.error/);
  assert.match(controller, /managedFiles.some\(file => file.id === filename && file.canCopy\)/);
  assert.match(controller, /if \(management.openCopy\(filename\)\) setSheet\('copy'\)/);
  const management = read('src/features/settings/use-data-management.ts');
  assert.match(management, /openCopy: \(filename: string\)/);
  assert.match(management, /setArtifactId\(filename.slice\(0, 32\)\); setDialog\('copy'\)/);
  assert.match(management, /session.copyBackup\(artifactId, pass\)/);
  assert.match(management, /generation.current === issued/);
  assert.match(screen, /accessibilityLabel="Original backup password"[\s\S]*?secureTextEntry/);
  assert.match(screen, /p.management.copyConfirmed \? p.pressDismiss : p.management.copyBackup/);
  assert.doesNotMatch(read('src/app/(tabs)/more/_layout.tsx'), /name="backup-history"/);
});


test('Backup toolbar has no redundant options action', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  assert.match(screen, /<SettingsScaffold title="Backup" onBack=\{p.back\}/);
  assert.doesNotMatch(screen, /rightAction=|p\.sheet === 'options'|openStorageFromSheet/);
  assert.match(screen, /label="Manage backups" onPress=\{\(\) => p.openSheet\('manage'\)\}/);
  assert.match(screen, /label="Backup encryption" value=\{p.previewEncryptionOn \? "On" : "Off"\}/);
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.doesNotMatch(controller, /'options'|openStorageFromSheet/);
  assert.match(read('src/features/settings/data-backup-screen.tsx'), /label="Storage information" onPress=\{props.openStorage\}/);
});


test('Backup encryption preview is opt-in and does not execute a backup or store a password', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.match(screen, /const sheetTitle = p.sheet === 'security' \? 'Backup encryption'/);
  assert.match(screen, /footer=\{p.sheet === 'security' \? <Button/);
  assert.match(screen, /label=\{p.encryptionSuccess \? 'Done' : p.isEncryptionSetup \? 'Turn on' : p.previewEncryptionOn \? 'Turn off' : 'Create password'\}/);
  assert.match(screen, /onPress=\{p.encryptionSuccess \? p.pressDismiss : p.isEncryptionSetup \? p.confirmEncryptionPreview : p.previewEncryptionOn \? p.turnOffEncryptionPreview : p.startSecurityPassword\}/);
  assert.match(screen, /disabled=\{p.encryptionSuccess \? p.controlsBusy : p.isEncryptionSetup \? !p.canConfirmEncryption : !p.canStartEncryption\}/);
  assert.match(screen, /p.sheet === 'security' && p.encryptionSuccess/);
  assert.match(screen, /Encryption is on/);
  assert.doesNotMatch(screen, /label="Show passwords"|ToggleIndicator/);
  assert.match(screen, /Protect your backups/);
  assert.match(screen, /TK Money cannot recover your encrypted backup/);
  assert.match(screen, /<PasswordField accessibilityLabel="Backup password"[\s\S]*?secureTextEntry=\{!p.showPassword\}[\s\S]*?onToggleVisibility=\{p.togglePasswordVisibility\}/);
  assert.match(screen, /<PasswordField accessibilityLabel="Confirm backup password"[\s\S]*?secureTextEntry=\{!p.showConfirmation\}[\s\S]*?onToggleVisibility=\{p.toggleConfirmationVisibility\}/);
  assert.match(screen, /p.passwordHint/);
  assert.match(screen, /label="Backup encryption" value=\{p.previewEncryptionOn \? "On" : "Off"\}/);
  assert.match(screen, /UI preview only/);
  assert.match(controller, /\[previewEncryptionOn, setPreviewEncryptionOn\] = useState\(false\)/);
  assert.match(controller, /const encryptionPreview = selected.status === 'selected'/);
  assert.match(controller, /sheet === 'security' && !previewEncryptionOn\) \{ tap\(\); setVisible\(true\)/);
  assert.match(controller, /dispatchPasswordVisibility\(\{ type: 'reset' \}\); setVisible\(false\)/);
  assert.match(controller, /if \(returnToSecurity\) setSheet\('security'\)/);
  const confirm = controller.slice(controller.indexOf('confirmEncryptionPreview: () =>'), controller.indexOf('turnOffEncryptionPreview: () =>'));
  assert.match(confirm, /requireBackupPassword\(draft\)/);
  assert.match(confirm, /if \(draft !== confirmed\) return/);
  assert.match(confirm, /secrets.current = \{ password: '', confirmation: '' \}/);
  assert.match(confirm, /dispatchPasswordVisibility\(\{ type: 'reset' \}\); setVisible\(false\)/);
  assert.match(confirm, /setPreviewEncryptionOn\(true\); setEncryptionSuccess\(true\)/);
  assert.doesNotMatch(confirm, /clear\(\)|setSheet\(/);
  assert.match(controller, /setEncryptionSuccess\(false\); setSheet\(null\)/);
  assert.doesNotMatch(confirm, /session\.create|AsyncStorage|SecureStore/);
  assert.match(controller, /setPreviewEncryptionOn\(false\)/);
  assert.doesNotMatch(controller, /session\.create\(/);
  assert.doesNotMatch(controller, /AsyncStorage|SecureStore|Keychain|Keystore/);
});


test('Backup navigation defers initial inspection and keeps sheet host and controls stable', () => {
  const layout = read('src/app/(tabs)/more/_layout.tsx');
  const controller = read('src/features/settings/use-data-backup.ts');
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  assert.match(layout, /<BackupNavigationContext.Provider/);
  assert.equal((layout.match(/transitionEnd: \(\{ data \}\) => completeOpening\(route.key, data.closing\)/g) ?? []).length, 2);
  assert.match(layout, /if \(!closing\) setCompletedKeys/);
  assert.match(layout, /removed: \(\) => removeOpening\(route.key\)/);
  assert.match(controller, /openingReady = stackReduceMotion \|\| completedKeys.has\(route.key\) \|\| navigation.getState\(\)\?\.routes\[0\]\?\.key === route.key/);
  assert.match(controller, /if \(screen !== 'manage' \|\| !session \|\| !openingReady\) return/);
  assert.match(controller, /return scheduleAfterSceneLayout\(requestAnimationFrame, cancelAnimationFrame,/);
  assert.match(controller, /!focused.current \|\| !navigation.isFocused\(\) \|\| previewTimer.current !== null \|\| managementSession\?\.getSnapshot\(\).busy/);
  assert.match(controller, /if \(!current.busy && current.availability.status !== 'ready'\) void session.inspect\(\)/);
  assert.match(controller, /navigationGate.current.reset\(\)/);
  assert.match(controller, /navigationGate.current.open\(navigate,/);
  assert.match(controller, /openStorage: \(\) => openDestination/);
  assert.match(screen, /dismissDisabled=\{p.controlsBusy\} keyboardAvoiding headerGap="compact"/);
  assert.doesNotMatch(screen, /keyboardAvoiding=\{/);
  assert.ok(screen.lastIndexOf('{p.state.busy ?') > screen.lastIndexOf('label="Manage backups"'));
  assert.ok(screen.lastIndexOf('{p.automatic.error &&') > screen.lastIndexOf('label="Manage backups"'));
  assert.match(controller, /inventoryReady = !!state.storage && !state.error/);
  assert.match(controller, /canCopy: finalized && management.canOpen && !controlsBusy/);
  assert.doesNotMatch(controller, /session\.create\(/);
});


test('Backup password eye controls reveal only the focused field inside shared outlined fields', () => {
  const field = read('src/shared/ui/password-field.tsx');
  const controller = read('src/features/settings/use-data-backup.ts');
  assert.match(field, /field: \{ \.\.\.inputTokens.outline, flexDirection: 'row', alignItems: 'center' \}/);
  assert.match(field, /<InputField \{\.\.\.props\} secureTextEntry=\{secureTextEntry\} autoCapitalize="none" autoCorrect=\{false\}/);
  assert.match(field, /variant="plain" padding="inset" grow/);
  assert.match(field, /<Button iconOnly variant="ghost" tone="neutral" size="md" disabled=\{props.disabled \|\| visibilityToggleDisabled\}/);
  assert.match(field, /name=\{secureTextEntry \? 'visibility' : 'visibility_off'\}/);
  assert.match(field, /onPress=\{onToggleVisibility\}/);
  assert.doesNotMatch(field, /useState|AsyncStorage|SecureStore/);
  const input = read('src/shared/ui/input-field.tsx');
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  assert.match(input, /onFocus\?\.\(\)/);
  assert.match(input, /onBlur\?\.\(\)/);
  assert.match(input, /keyboardControl\?\.onFocus\(nativeInput.current\)/);
  assert.match(input, /keyboardControl\?\.onBlur\(nativeInput.current\)/);
  assert.match(controller, /useReducer\(reducePasswordVisibility, initialPasswordVisibility\)/);
  assert.match(controller, /showPassword: visible && !controlsBusy && passwordVisibility.active === 'password' && passwordVisibility.revealed/);
  assert.match(controller, /showConfirmation: visible && !controlsBusy && passwordVisibility.active === 'confirmation' && passwordVisibility.revealed/);
  assert.match(controller, /dispatchPasswordVisibility\(\{ type: 'focus', field \}\)/);
  assert.match(controller, /dispatchPasswordVisibility\(\{ type: 'blur', field \}\)/);
  assert.match(controller, /dispatchPasswordVisibility\(\{ type: 'toggle', field: 'password' \}\)/);
  assert.match(controller, /dispatchPasswordVisibility\(\{ type: 'toggle', field: 'confirmation' \}\)/);
  assert.match(controller, /dispatchPasswordVisibility\(\{ type: 'reset' \}\); setVisible\(false\)/);
  for (const field of ['password', 'confirmation']) {
    assert.ok(screen.includes("visibilityToggleDisabled={p.activePasswordField !== '" + field + "'}"));
    assert.ok(screen.includes("onFocus={() => p.focusPasswordField('" + field + "')}"));
    assert.ok(screen.includes("onBlur={() => p.blurPasswordField('" + field + "')}"));
  }
});


test('Back up now runs only an inline admitted UI preview with no modal or file write', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const controller = read('src/features/settings/use-data-backup.ts');
  const start = controller.slice(controller.indexOf('startBackupPreview: () =>'), controller.indexOf('startSecurityPassword: () =>'));
  assert.match(screen, /loadingLabel="Backing up\.\.\." loading=\{p.backupPreviewRunning\}/);
  assert.match(screen, /onPress=\{p.startBackupPreview\}/);
  assert.match(screen, /<ActivityIndicator color=\{colors.textPrimary\} size="small"/);
  assert.match(screen, /<Text accessibilityLiveRegion="polite" style=\{body\}>\{p.backupPreviewStatus\}<\/Text>/);
  assert.doesNotMatch(screen, /Create encrypted backup|p\.openPassword|p\.submit/);
  assert.match(start, /!encryptionPreview \|\| !canUseSheet\(\) \|\| visible \|\| sheet !== null \|\| !session/);
  assert.match(start, /current.busy \|\| current.availability.status !== 'ready'/);
  assert.match(start, /setBackupPreviewStage\('preparing'\)/);
  assert.match(start, /previewTimer.current = setTimeout/);
  assert.match(start, /focused.current && navigation.isFocused\(\)/);
  assert.doesNotMatch(start, /setSheet\(|setVisible\(|session\.create|setPreviewEncryptionOn/);
  assert.match(controller, /clearTimeout\(previewTimer.current\)/);
  assert.match(controller, /focused.current = false; cancelBackupPreview\(\); clear\(\)/);
  assert.match(controller, /previewTimer.current === null && !management.visible/);
  assert.match(controller, /Preview complete. No backup created./);
  assert.match(controller, /UI preview only. No backup is created./);
  assert.doesNotMatch(controller, /session\.create\(|openPassword:|canSubmit:/);
});


test('Backup summary uses the owner-selected cloud outline and one centered progress spinner', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  assert.match(screen, /<MaterialSymbol name=\{p.backupSummaryIcon\} size=\{iconTokens.backupSummary\}/);
  assert.match(screen, /p.backupPreviewRunning && <View pointerEvents="none" style=\{\[StyleSheet.absoluteFill, styles.cloudSpinner\]\}/);
  assert.match(screen, /cloudSpinner: \{ alignItems: 'center', justifyContent: 'center' \}/);
  assert.equal((screen.match(/<ActivityIndicator\b/g) ?? []).length, 1);
  assert.match(symbols, /cloud: \{\s*weight: 300, viewBox: '0 -960 960 960'/);
  assert.match(assets, /ce16522e16b96591d5d9eb37ae9244ec43692a4b/);
});


test('Cloud summary prioritizes progress, then opt-in encryption preview, then preview completion', () => {
  const controller = read('src/features/settings/use-data-backup.ts');
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  assert.match(controller, /backupSummaryIcon: backupPreviewRunning \? 'cloud' as const\s*: encryptionPreview && previewEncryptionOn \? 'cloud_lock' as const\s*: backupPreviewStage === 'complete' \? 'cloud_done' as const : 'cloud' as const/);
  assert.match(controller, /setBackupPreviewStage\('preparing'\)/);
  assert.match(controller, /setBackupPreviewStage\('idle'\)/);
  assert.match(controller, /Preview complete. No backup created./);
  assert.match(screen, /name=\{p.backupSummaryIcon\} size=\{iconTokens.backupSummary\}/);
  assert.doesNotMatch(screen, /absoluteFillObject/);
  assert.match(symbols, /cloud_done: \{\s*weight: 300, viewBox: '0 -960 960 960'/);
  assert.match(symbols, /cloud_lock: \{\s*weight: 300, viewBox: '0 -960 960 960'/);
  assert.match(assets, /d435e556ef3394e00d9a8e34df2ab77c31442821/);
  assert.match(assets, /3e7ef4da1c2e638e2c37952b336acfc0e6f591df/);
  assert.doesNotMatch(controller, /session\.create\(/);
});


test('Backup location uses the owner-selected Google Drive and iCloud glyphs without enabling providers', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  assert.match(screen, /p\.providerOptions\.map\(option => <SelectionRow key=\{option\.value\} label=\{option\.label\} accessibilityLabel=\{option\.label \+ ', unavailable'\}\s+disabled onPress=\{\(\) => \{\}\} leading=\{<MaterialSymbol name=\{option\.value === 'google-drive' \? 'add_to_drive' : 'cloud_upload'\} size=\{iconTokens\.settingsRow\} color=\{colors\.textSecondary\}/);
  assert.match(symbols, /add_to_drive: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(assets, /5acef6b87488d522f8089f9059f7392ec40d8c16/);
  assert.match(symbols, /cloud_upload: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(assets, /f0450ed74287a85561f41cc3ff34fc197af160f0/);
  assert.match(symbols, /cloud_off: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(assets, /62faad0f221e7673d86831854207f27e98b2dcfc/);
  const location = screen.slice(screen.indexOf("p.sheet === 'cloud-destination' ? <>"), screen.indexOf("p.sheet === 'frequency' ? <>"));
  assert.match(location, /label="None"[\s\S]*?name="cloud_off"/);
  assert.doesNotMatch(location, /value="Selected"|value="Unavailable"|showChevron=\{false\}/);
  assert.match(read('src/shared/ui/selection-row.tsx'), /onPress && showChevron && <DisclosureIndicator/);
});


test('Backup summary cloud uses the dedicated 64dp role and truthful empty values', () => {
  const screen = read('src/features/settings/automatic-backup-screen.tsx');
  const controller = read('src/features/settings/use-data-backup.ts');
  const geometry = read('src/shared/theme/tokens/foundation/geometry.ts');
  const primitives = read('src/shared/theme/tokens/primitive/values.ts');
  assert.match(primitives, /dp64: 64,/);
  assert.match(geometry, /emptyState: size\.dp48,/);
  assert.match(geometry, /backupSummary: size\.dp64,/);
  assert.match(geometry, /settingsRow: size\.dp24,/);
  assert.match(screen, /name=\{p.backupSummaryIcon\} size=\{iconTokens.backupSummary\}/);
  assert.match(screen, /<ActivityIndicator color=\{colors.textPrimary\} size="small"/);
  assert.match(controller, /lastBackup: receipt \? new Date\(receipt.createdAt\).toLocaleString\(\) : inventoryReady && !state.busy && state.availability.status === 'ready' && state.history.length === 0 \? 'Never' : '—'/);
  assert.match(controller, /backupSize: receipt && Number.isSafeInteger\(receipt.bytes\) && receipt.bytes >= 0 \? humanBytes\(receipt.bytes\) : '—'/);
  assert.doesNotMatch(controller, /backupSize: humanBytes\(receipt\?\.bytes\)/);
  assert.match(controller, /Preview complete. No backup created./);
});


test('Backup sheets use existing selector, editor, password and dismissal contracts', () => {
  const backup = read('src/features/settings/automatic-backup-screen.tsx');
  const maintenance = read('src/features/settings/data-management-sheet.tsx');
  const hook = read('src/features/settings/use-data-backup.ts');
  const manager = read('src/features/settings/use-data-management.ts');
  for (const view of [backup, maintenance]) {
    assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
    assert.match(view, /keyboardAvoiding headerGap="compact"/);
    assert.match(view, /actionPresentation=\{[^}]+ \? 'ghost' : 'end'\}/);
    assert.match(view, /footerSpacing=\{[^}]+ \? 'roomy' : 'standard'\}/);
    assert.doesNotMatch(view, /<Modal\b|useState\(|useHapticFeedback\(/);
  }
  assert.match(backup, /<OptionRow profile="emphasis" label="Off" selected/);
  assert.match(backup, /selected=\{p.automatic.ready && p.automatic.settings.schedule === option.value\}/);
  assert.match(backup, /selected=\{p.automatic.ready && p.automatic.settings.retention === value\}/);
  assert.match(backup, /<PasswordField accessibilityLabel="Original backup password"[\s\S]*?secureTextEntry=\{!p.management.showPassword\}/);
  for (const label of ['CSV', 'JSON', 'Excel (.xlsx)']) assert.ok(maintenance.includes('<OptionRow profile="emphasis" label="' + label + '"'));
  const restore = read('src/features/settings/restore-flow-content.tsx');
  assert.match(restore, /<PasswordField accessibilityLabel="Restore backup password"[\s\S]*?secureTextEntry=\{!m.showPassword\}/);
  assert.match(maintenance, /onDismiss=\{m.dismiss\} onPressDismiss=\{m.pressDismiss\}/);
  assert.match(backup, /onDismiss=\{p.dismiss\} onPressDismiss=\{p.pressDismiss\}/);
  assert.match(hook, /if \(sheet === 'copy' \|\| sheet === 'retention'\) \{[\s\S]*?setSheet\('manage'\); return;/);
  assert.match(manager, /useReducer\(reducePasswordVisibility, initialPasswordVisibility\)/);
  assert.match(manager, /showPassword: passwordActive && passwordVisibility.active === 'password' && passwordVisibility.revealed/);
  assert.match(manager, /dispatchPasswordVisibility\(\{ type: 'reset' \}\); generation.current\+\+/);
  assert.match(manager, /canExecute: false, canBackUpReset: false/);
  assert.match(hook, /useHapticFeedback\(\)/);
  assert.match(manager, /useHapticFeedback\(\)/);
  assert.doesNotMatch(hook, /session\.create\(/);
});


test('More Data & Backup uses the owner-selected light home storage glyph at the existing row size', () => {
  const more = read('src/features/settings/more-screen.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  assert.match(more, /label="Data & Backup"[\s\S]*?onPress=\{onOpenDataBackup\}\s+leading=\{<MaterialSymbol name="home_storage" size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  assert.match(more, /label="Account Groups"[\s\S]*?leading=\{<MaterialSymbol name="grid_view" size=\{iconTokens.settingsRow\}/);
  assert.match(symbols, /home_storage: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(assets, /afb011b40a385a622193892616a3f25305c566d3/);
});


test('Export and Import use matching weight-200 file glyphs with opposite interior arrows', () => {
  const screen = read('src/features/settings/data-backup-screen.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  assert.match(screen, /label="Export data" onPress=\{props.management.openExport\} disabled=\{!props.management.canOpen \|\| props.visible\}\s+leading=\{<MaterialSymbol name="upload_file" size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  assert.match(screen, /label="Import data" onPress=\{props.management.openImport\} disabled=\{!props.management.canOpen \|\| props.visible\} separator\s+leading=\{<MaterialSymbol name="download_file" size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  const glyph = name => icons.match(new RegExp('  ' + name + ": \\{\\s*weight: 200, viewBox: '0 -960 960 960',\\s*d: '([^']+)'"))?.[1];
  const up = glyph('upload_file');
  const down = glyph('download_file');
  assert.ok(up && down);
  assert.ok(up.startsWith('M464-289.23h32V-460'));
  assert.ok(down.startsWith('M464-521.85h32V-351.08'));
  assert.equal(up.slice(up.indexOf('Z') + 1), down.slice(down.indexOf('Z') + 1));
  assert.match(assets, /e71d5344af20cb7ae9f89bc0f43c0bee7be3d970/);
});


test('Backup and Restore use the approved matching light storage drive icons', () => {
  const screen = read('src/features/settings/data-backup-screen.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  assert.match(screen, /label="Backup" onPress=\{props.openManageBackup\} disabled=\{props.state.busy \|\| props.management.state.busy\}\s+leading=\{<MaterialSymbol name="storage_backup" size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  assert.match(screen, /label="Restore" onPress=\{props.management.openRestore\} disabled=\{!props.management.canOpen \|\| props.visible\} separator\s+leading=\{<MaterialSymbol name="storage_restore" size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  const glyph = name => icons.match(new RegExp('  ' + name + ": \\{\\s*weight: 200, viewBox: '0 -960 960 960',\\s*d: '([^']+)'"))?.[1];
  const up = glyph('storage_backup');
  const down = glyph('storage_restore');
  assert.ok(up && down);
  assert.ok(up.startsWith('M464-520v-290'));
  assert.ok(down.startsWith('M464-872v290'));
  assert.equal(up.slice(up.indexOf('Z') + 1), down.slice(down.indexOf('Z') + 1));
  assert.match(assets, /local original vector glyphs based on the owner-approved storage-drive\/up-down-arrow visual reference/);
});


test('Reset rows use selected light eraser and optical-20 delete without changing safety gates', () => {
  const screen = read('src/features/settings/data-backup-screen.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  const management = read('src/features/settings/use-data-management.ts');
  assert.match(screen, /label="Reset contents only" tone="destructive" onPress=\{props.management.openFinancialReset\} disabled=\{!props.management.canOpen \|\| props.visible\}\s+accessibilityHint="Execution unavailable. Opens reset information."\s+leading=\{<MaterialSymbol name="ink_eraser" size=\{iconTokens.settingsRow\} color=\{colors.destructive\}/);
  assert.match(screen, /label="Complete reset" tone="destructive" onPress=\{props.management.openAppReset\} disabled=\{!props.management.canOpen \|\| props.visible\} separator\s+accessibilityHint="Execution unavailable. Opens reset information."\s+leading=\{<MaterialSymbol name="delete" weight=\{200\} size=\{iconTokens.settingsRow\} color=\{colors.destructive\}/);
  assert.match(icons, /ink_eraser: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(icons, /const lightSymbols = \{[\s\S]*?delete: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(assets, /61c00ac1d17064fea865d34195fe7b5380b0d2a9/);
  assert.match(assets, /89a8684c01638d95d9c269720460237d83ec94e9/);
  assert.match(management, /canExecute: false, canBackUpReset: false/);
});


test('Reset preview reuses one shared sheet and never admits native deletion', () => {
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const content = read('src/features/settings/reset-preview-content.tsx');
  const hook = read('src/features/settings/use-data-management.ts');
  const timer = read('src/features/settings/reset-preview.ts');
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(sheet, /m.resetDialog \? <ResetPreviewContent/);
  assert.match(sheet, /m.resetDialog \? <Button label=\{resetLabel\}/);
  assert.match(sheet, /onPress=\{m.resetState.stage === 'confirm' \? m.startResetPreview : m.pressDismiss\}/);
  assert.match(sheet, /m.resetState.stage === 'countdown' \? 'outline' : 'filled'/);
  assert.doesNotMatch(sheet, /Type RESET|Back up & reset|Reset without backup/);
  assert.match(content, /No data deleted/);
  assert.match(content, /UI preview only/);
  assert.match(content, /<MaterialSymbol name="delete" weight=\{200\}/);
  assert.match(content, /<MaterialSymbol name="ink_eraser"/);
  assert.doesNotMatch(content, /useState|useEffect|setTimeout|<BottomSheet/);
  assert.match(hook, /AppState.addEventListener\('change', next =>/);
  assert.match(hook, /if \(next !== 'active'\) resetPreview.cancel\(\)/);
  assert.match(hook, /generation.current\+\+; resetPreview.cancel\(\)/);
  assert.match(hook, /canExecute: false, canBackUpReset: false/);
  assert.match(timer, /RESET_PREVIEW_SECONDS = 5/);
  assert.doesNotMatch(timer, /AsyncStorage|sqlite|session\.|fetch\(/);
});


test('restore uses three stages, full backup, real authentication and disabled cloud', () => {
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const content = read('src/features/settings/restore-flow-content.tsx');
  const hook = read('src/features/settings/use-data-management.ts');
  const session = read('src/data/maintenance/management-session.ts');
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(sheet, /<RestoreFlowContent/);
  assert.match(sheet, /onPress=\{m.authenticate\}/);
  assert.match(sheet, /restore.stage === 'details' \? <Button label="Restore Data"/);
  assert.doesNotMatch(sheet, /Select accounts|startRestorePreview/);
  assert.match(content, /providerOptions.map/);
  assert.match(content, /accessibilityLabel=\{option.label \+ ', unavailable'\}/);
  assert.doesNotMatch(content, /Select all accounts|Restore app settings|CheckboxIndicator|restoreAccounts/);
  assert.match(content, /Full restore replaces current financial data and restores the saved app preferences/);
  assert.match(content, /No data restored/);
  assert.match(hook, /session.previewRestore\(artifactId, pass, restoreFlow.candidate.digest\)/);
  assert.match(hook, /verified.preview\?\.artifactId === artifactId && verified.preview.digest === restoreFlow.candidate\?\.digest && !verified.busy\) dispatchRestore\(\{ type: 'verified' \}\)/);
  assert.doesNotMatch(hook, /restoreAccounts|selectedIds|toggleRestoreAccount|toggleRestoreSettings/);
  assert.match(hook, /canExecute: false, canBackUpReset: false/);
  assert.match(session, /await ports.validateImage\(payload\); admit\(\);\s*if \(issued !== generation\) return false;\s*const preview: RestorePreview/);
  assert.doesNotMatch(session, /projectRestoreAccounts|restoreAccounts/);
  assert.doesNotMatch(content, /useState|useEffect|setTimeout|<BottomSheet/);
});


test('restore detects the selected envelope automatically and never offers manual encryption choices', () => {
  const content = read('src/features/settings/restore-flow-content.tsx');
  const hook = read('src/features/settings/use-data-management.ts');
  const sheet = read('src/features/settings/data-management-sheet.tsx');
  const flow = read('src/features/settings/restore-flow.ts');
  const session = read('src/data/maintenance/management-session.ts');
  const container = read('src/data/backup/container.ts');
  assert.doesNotMatch(content, /Encryption On|Encryption Off|label="Encryption"|chooseSampleRestore|preview-only/);
  assert.match(content, /m.restorePasswordRequired \? <>[\s\S]*?<PasswordField accessibilityLabel="Restore backup password"[\s\S]*?<\/> : null/);
  assert.match(sheet, /disabled=\{!m.canRestorePreview\}/);
  assert.match(hook, /restorePasswordRequired = requiresRestorePassword\(restoreFlow\)/);
  assert.match(hook, /session.inspectRestore\(id\)/);
  assert.match(hook, /inspectSelectedBackup\(id, 'file', issued\)/);
  assert.match(hook, /inspectSelectedBackup\(filename.slice\(0, 32\), 'local', issued\)/);
  assert.match(hook, /session.previewRestore\(artifactId, pass, restoreFlow.candidate.digest\)/);
  assert.match(flow, /encryption: action.candidate.encryption/);
  assert.match(session, /const encryption = inspectBackupEncryption\(content\)/);
  assert.match(session, /expectedDigest !== undefined && backupDigest\(content\) !== expectedDigest/);
  assert.match(container, /function inspectBackupEncryption[\s\S]*?parseEncryptedEnvelope\(container\);[\s\S]*?return 'on'/);
  assert.match(container, /const envelope = parseEncryptedEnvelope\(container\)/);
});


test('restore details account row is conditional on cloud identity, not financial accounts', () => {
  const content = read('src/features/settings/restore-flow-content.tsx');
  const hook = read('src/features/settings/use-data-management.ts');
  const flow = read('src/features/settings/restore-flow.ts');
  assert.match(content, /m.restoreLocationRows.map\(\(row, index\) => <SelectionRow key=\{row.label\} label=\{row.label\} value=\{row.value\}/);
  assert.match(hook, /restoreLocationRows: restoreLocationRows\(restoreFlow.source\)/);
  assert.match(flow, /if \(source === 'local'\) return \[\{ label: 'Location', value: 'Local Storage' \}\]/);
  assert.match(flow, /if \(source === 'file'\) return \[\{ label: 'Location', value: 'Selected file' \}\]/);
  assert.match(flow, /label: 'Account', value: source.accountLabel\?\.trim\(\) \|\| 'Unavailable'/);
  assert.match(flow, /export type RestoreSource = 'local' \| 'file';/);
  assert.match(content, /providerOptions.map\(option => <SelectionRow[\s\S]*?separator disabled/);
  assert.doesNotMatch(content, /@gmail\.com|@icloud\.com|sample@example\.invalid/);
});


test('storage information presents only the measured local summary, financial counts and backup sections', () => {
  const screen = read('src/features/settings/storage-information-screen.tsx');
  const hook = read('src/features/settings/use-storage-information.ts');
  const session = read('src/data/maintenance/management-session.ts');
  const model = read('src/features/settings/storage-information-model.ts');
  const report = read('src/data/maintenance/storage-report.ts');
  const headings = [...screen.matchAll(/accessibilityRole="header" style=\{heading\}>([^<]+)<\/Text>/g)].map(match => match[1]);
  assert.deepEqual(headings, ['Storage usage', 'Financial data', 'Backups', 'Cloud backups']);
  for (const [label, value] of [
    ['Financial data', 'databaseSize'], ['Local backups', 'localBytes'], ['Total accounts', 'accounts'],
    ['Active accounts', 'active'], ['Archived accounts', 'archived'], ['Transactions', 'transactions'],
    ['Saved backups', 'backups'], ['Local backup storage', 'localBytes'],
  ]) assert.ok(screen.includes(`label="${label}" value={p.${value}}`), label);
  assert.match(screen, /p.statusLabel/);
  assert.match(screen, /Includes financial data storage and local backup files\. Other app files and cloud storage are not included\./);
  assert.doesNotMatch(screen, /Database information|Database size|Schema version|schemaVersion|SQLite|database page allocation|database journal files|diagnostics|Total local data size|Other local data|useState|useEffect/i);
  assert.doesNotMatch(screen, /onPress=|<SelectionRow label="Refresh information"/);
  assert.match(screen, /refresh=\{\{ refreshing: p.busy, onRefresh: p.refresh \}\}/);
  assert.match(hook, /storageInformationModel\(report\)/);
  assert.match(session, /projectStorageReport\(payload.database, files\)/);
  assert.match(report, /databaseBytes: database.databaseBytes/);
  assert.match(report, /schemaVersion: database.schemaVersion/); // Internal validation metadata remains.
  assert.match(report, /backupBytes: inventoryMeasured \? bytes! : null/);
  assert.match(model, /report.databaseBytes \+ report.backupBytes/);
});

test('storage cloud rows are render-only, conditional on verified cloud projection, never on settings or simulated state', () => {
  const screen = read('src/features/settings/storage-information-screen.tsx');
  const model = read('src/features/settings/storage-information-model.ts');
  const session = read('src/data/maintenance/management-session.ts');
  assert.match(screen, /\{p.cloud !== null && <>[\s\S]*?>Cloud backups<\/Text>[\s\S]*?label="Backup location" value=\{p.cloud.location\}[\s\S]*?label="Saved backups" value=\{p.cloud.backups\}[\s\S]*?label="Cloud storage used" value=\{p.cloud.bytes\}[\s\S]*?<\/>\}/);
  assert.match(model, /cloud\?\.connectionVerified === true && cloud.inventoryVerified === true/);
  assert.match(model, /cloud: verifiedCloud \?/);
  assert.doesNotMatch(model, /AutomaticSettings|previewEncryption|cloudLocation/);
  assert.match(session, /projectStorageReport\(payload.database, files\)/);
});


test('Storage information uses the approved original light donut_small row icon only', () => {
  const screen = read('src/features/settings/data-backup-screen.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const assets = read('src/shared/assets/material-symbols/README.md');
  const storage = read('src/features/settings/storage-information-screen.tsx');
  assert.match(screen, /label="Storage information" onPress=\{props.openStorage\} disabled=\{props.state.busy \|\| props.management.state.busy\} separator\s+leading=\{<MaterialSymbol name="donut_small" size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  assert.match(symbols, /donut_small: \{\s*weight: 200, viewBox: '0 -960 960 960'/);
  assert.match(assets, /613fe9d5d72d106750efddbce6ec5da47589b38e/);
  assert.match(storage, /<MaterialTabIcon name="database" weight=\{300\} size=\{iconTokens.backupSummary\}/);
});

test('Data & Backup menu does not start the expensive backup inventory inspection on focus', () => {
  const menu = read('src/app/(tabs)/more/data-backup.tsx');
  const manage = read('src/app/(tabs)/more/automatic-backup.tsx');
  const controller = read('src/features/settings/use-data-backup.ts');
  const management = read('src/features/settings/use-data-management.ts');
  const storage = read('src/features/settings/use-storage-information.ts');
  assert.match(menu, /<DataBackupScreen \{\.\.\.useDataBackup\('menu'\)\}/);
  assert.match(manage, /<ManageBackupScreen \{\.\.\.useDataBackup\('manage'\)\}/);
  assert.match(controller, /if \(screen !== 'manage' \|\| !session \|\| !openingReady\) return;[\s\S]*?scheduleAfterSceneLayout[\s\S]*?void session.inspect\(\)/);
  assert.match(controller, /\[screen, session, managementSession, openingReady, navigation\]/);
  assert.match(controller, /useDataManagement\(state.busy \|\| backupPreviewRunning\)/);
  assert.match(management, /canOpen: !!session && !backupBusy && !state.busy/);
  assert.match(management, /!session.getSnapshot\(\).busy && !submitted.current/);
  assert.match(storage, /if \(session\) void session.inspectStorage\(\)/);
});

test('Storage information uses consistent missing-value placeholders on first load and refresh', () => {
  const screen = read('src/features/settings/storage-information-screen.tsx');
  const model = read('src/features/settings/storage-information-model.ts');
  const session = read('src/data/maintenance/management-session.ts');
  const hook = read('src/features/settings/use-storage-information.ts');
  assert.match(model, /const missingValue = '-'/);
  assert.doesNotMatch(model, /'Unavailable'/);
  assert.match(screen, /\{p.measuredTotal\}<\/Text>/);
  assert.match(screen, /p.statusLabel/);
  assert.match(screen, /refresh=\{\{ refreshing: p.busy, onRefresh: p.refresh \}\}/);
  assert.match(session, /async inspectStorage\(\) \{\s*if \(state.busy\) return; update\(\{ busy: true, storageReport: null \}\)/);
  assert.match(hook, /const refresh = \(\) => \{[\s\S]*?void session.inspectStorage\(\);/);
});

test('storage refresh follows Account haptic admission without feedback on focus or duplicate pulls', () => {
  const hook = read('src/features/settings/use-storage-information.ts');
  const screen = read('src/features/settings/storage-information-screen.tsx');
  const account = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const session = read('src/data/maintenance/management-session.ts');
  assert.match(hook, /const \{ tap \} = useHapticFeedback\(\)/);
  assert.match(hook, /useFocusEffect\(useCallback\(\(\) => \{ if \(session\) void session.inspectStorage\(\); \}, \[session\]\)\)/);
  assert.match(hook, /const refresh = \(\) => \{\s*if \(!session\) return;\s*const shown = session.getSnapshot\(\);\s*if \(shown.busy\) return;\s*void session.inspectStorage\(\);[\s\S]*?if \(session.getSnapshot\(\) === shown\) return;\s*try \{ tap\(\); \} catch/);
  assert.equal((hook.match(/\btap\(\)/g) ?? []).length, 1);
  assert.match(account, /if \(adapter.getSnapshot\(\) === shown\) return null;\s*try \{ tap\(\); \} catch/);
  assert.match(session, /async inspectStorage\(\) \{\s*if \(state.busy\) return; update\(\{ busy: true, storageReport: null \}\)/);
  assert.match(screen, /onRefresh: p.refresh/);
  assert.match(screen, /nativeEvent.actionName === 'refresh' && !p.busy\) p.refresh\(\)/);
  assert.doesNotMatch(screen, /useHapticFeedback|Vibration|expo-haptics/);
});

test('storage opts into native pull-to-refresh without changing other settings gestures or adding a visible action row', () => {
  const screen = read('src/features/settings/storage-information-screen.tsx');
  const settings = read('src/features/settings/settings-scaffold.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const branch = scaffold.split('<ScrollView overScrollMode="never"')[1].split('</ScrollView>')[0];
  assert.doesNotMatch(screen, /<SelectionRow label="Refresh information"|<RefreshControl|<ScrollView/);
  assert.match(screen, /refresh=\{\{ refreshing: p.busy, onRefresh: p.refresh \}\}/);
  assert.match(settings, /refresh\?: \{ refreshing: boolean; onRefresh: \(\) => void \}/);
  assert.match(settings, /<ScreenScaffold profile="settings"[^>]*refresh=\{refresh\}/);
  assert.match(branch, /alwaysBounceVertical=\{props.refresh \? true : undefined\}/);
  assert.match(scaffold, /const refresh = props.profile === 'settings' \? props.refresh : props.profile === 'tab' \? props.scroll\?\.refresh : undefined;/);
  assert.match(scaffold, /const refreshControl = refresh \? <RefreshControl \{\.\.\.refresh\}\s*progressViewOffset=\{topBar.height \+ insets.top\} tintColor=\{colors.accent\}\s*colors=\{\[colors.accent\]\} progressBackgroundColor=\{colors.surface\} \/> : undefined;/);
  assert.equal((scaffold.match(/<RefreshControl\b/g) ?? []).length, 1);
  assert.match(branch, /refreshControl=\{refreshControl\}/);
  assert.match(branch, /\{\.\.\.\(props.refresh \? undefined : props.panHandlers\)\}/);
  assert.match(branch, /translateY: props.refresh \|\| props.reduceMotion \? 0 : props.pullOffset/);
  assert.match(screen, /accessibilityActions=\{p.busy \? \[\] : \[\{ name: 'refresh', label: 'Refresh information' \}\]\}/);
  assert.match(screen, /nativeEvent.actionName === 'refresh' && !p.busy\) p.refresh\(\)/);
});

test('restore loads its own inventory and reports picker failure without menu inspection', () => {
  const hook = read('src/features/settings/use-data-management.ts');
  const view = read('src/features/settings/restore-flow-content.tsx');
  const session = read('src/data/maintenance/management-session.ts');
  assert.match(hook, /void session.inspectLocalBackups\(\)/);
  assert.match(view, /m.state.restoreInventory/);
  assert.doesNotMatch(view, /state.history/);
  assert.match(session, /async pickBackup\(\): Promise<string \| null>/);
  assert.match(session, /Could not open the selected backup/);
  assert.match(hook, /session.getSnapshot\(\).restoreInventory\?\.some/);
});

test('confirmed import fingerprint is checked before the first financial command', () => {
  const owner = read('src/platform/accounts/isolated-account-upgrade-orchestrator.ts');
  const session = read('src/data/maintenance/management-session.ts');
  assert.match(owner, /if \(plan.fingerprint !== expectedFingerprint\) throw new ImportPlanChangedError\(\);\s*for \(const command of plan.commands\)/);
  assert.match(session, /ports.importRecords\(records, fingerprint\)/);
  assert.match(owner, /atomic-default-cash-v1-v11-record-import-v6/);
});
