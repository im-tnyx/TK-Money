import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { OptionRow } from '../../shared/ui/option-row';
import { PasswordField } from '../../shared/ui/password-field';
import { SelectionRow } from '../../shared/ui/selection-row';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { spacing, typographyTokens } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';
export function DataManagementSheet({ management: m, state, reduceMotion }: ReturnType<typeof useDataBackup>) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const form = m.dialog === 'restore' || m.dialog === 'reset-financial' || m.dialog === 'reset-app';
  return <BottomSheet visible={m.visible} reduceMotion={reduceMotion} keyboardAvoiding headerGap="compact" contentGap={form ? 'roomy' : 'standard'}
    actionPresentation={form ? 'ghost' : 'end'} footerSpacing={form ? 'roomy' : 'standard'} dismissLabel="Cancel" onDismiss={m.dismiss} onPressDismiss={m.pressDismiss}
    dismissDisabled={m.state.busy} backdropLabel="Cancel data management"
    title={m.dialog === 'restore' ? 'Restore' : m.dialog === 'export' ? 'Export data' : m.dialog === 'import' ? 'Import data' : m.dialog === 'reset-financial' ? 'Reset contents only' : 'Complete reset'}
    footer={m.dialog === 'import' ? <Button label="Import verified records" disabled={!m.state.importPreview || !m.canOpen} onPress={m.confirmImport} width="full" /> : m.dialog === 'export'
      ? <Button label="Choose folder & export" onPress={m.exportRecords} disabled={!m.canOpen} width="full" />
      : m.dialog === 'restore'
        ? m.state.preview
          ? <Button label="Replace data with backup" tone="destructive" disabled={!m.canExecute || m.typed !== 'RESTORE'} onPress={() => {}} width="full" />
          : <Button label="Authenticate & preview backup" onPress={m.authenticate} disabled={!m.canPreview} width="full" />
        : <View style={styles.footerActions}>
          <Button label="Back up & reset" disabled={!m.canBackUpReset || m.typed !== 'RESET'} onPress={() => {}} width="full" />
          <Button label="Reset without backup" tone="destructive" disabled={!m.canExecute || m.typed !== 'RESET'} onPress={() => {}} width="full" />
        </View>}>
    {m.dialog === 'import' ? <>
      <Text style={body}>Only TK Money v2 active Cash accounts with zero or one opening entry are supported. Unsupported records are rejected. Import adds accounts through existing financial commands; it never replaces existing accounts. Review duplicates and confirm explicitly.</Text>
      <Card>
      <SelectionRow label="Accounts to add" value={m.state.importPreview ? String(m.state.importPreview.accounts) : 'Unavailable'} showChevron={false} />
      {m.state.importPreview?.items.map((item, index) => <SelectionRow key={index} label={item.name} value={item.amount + ' ' + item.currency} separator showChevron={false} />)}
      <SelectionRow label="Duplicates to skip" value={m.state.importPreview ? String(m.state.importPreview.duplicates) : 'Unavailable'} separator showChevron={false} />
      </Card>
    </> : m.dialog === 'export' ? <><OptionRow profile="emphasis" label="CSV" selected={m.format === 'csv'} disabled={!m.canOpen} onPress={() => m.setFormat('csv')} />
      <OptionRow profile="emphasis" label="JSON" selected={m.format === 'json'} disabled={!m.canOpen} onPress={() => m.setFormat('json')} />
      <OptionRow profile="emphasis" label="Excel (.xlsx)" selected={m.format === 'xlsx'} disabled={!m.canOpen} onPress={() => m.setFormat('xlsx')} /><Text style={caption}>Export contains unencrypted, sensitive financial records, including accounts, ledger history and financial evidence. Anyone with access to the selected folder may read them. Choose a trusted location. Export is not an encrypted backup and cannot be restored by this app. The app does not upload or sync automatically. Your chosen OS provider may transfer the file.</Text></> : <>
      <Text style={body}>{m.disclosure}</Text>
      {m.dialog === 'restore' && !m.state.preview && <>
        <Text style={body}>Select a finalized private backup or choose an encrypted file using the system picker. Enter its original password. Authentication is followed by isolated financial reconstruction; active data remains unchanged.</Text>
        <Button label="Choose backup file" onPress={m.pickBackup} disabled={m.state.busy} variant="outline" />
        <Button label="Save encrypted portable copy" onPress={m.copyBackup} disabled={!m.canPreview} variant="outline" />
        {state.history.filter(file => file.status !== 'incomplete').map(file => <OptionRow profile="plain" key={file.id} label={file.id}
          selected={file.id === m.artifactId + '.tkmoneybackup'} disabled={!m.canOpen} onPress={() => m.selectArtifact(file.id)} />)}
        <Text style={caption}>{state.history.some(file => file.status !== 'incomplete') ? 'Saved files are untrusted until verified.' : 'No finalized local backup observed. Create a backup or refresh Storage information.'}</Text>
        <PasswordField accessibilityLabel="Restore backup password" placeholder="Backup password" secureTextEntry={!m.showPassword}
          disabled={m.state.busy} maxLength={256} value={m.password} onChangeText={m.setPassword}
          visibilityToggleDisabled={!m.passwordFocused} onFocus={m.focusPassword} onBlur={m.blurPassword}
          onToggleVisibility={m.togglePasswordVisibility} />
      </>}
      {m.state.preview && m.dialog === 'restore' && <>
        <Card>
        <SelectionRow label="Verified backup creation time" value={m.state.preview.createdAt} showChevron={false} />

        <SelectionRow label="Accounts in backup" value={String(m.state.preview.accountCount)} separator showChevron={false} />
        <SelectionRow label="Verified financial records" value={String(m.state.preview.recordCount)} separator showChevron={false} />
        <SelectionRow label="Encrypted artifact bytes" value={String(m.state.preview.bytes)} separator showChevron={false} />
        </Card>

        <Text style={body}>Type RESTORE to confirm replacement when execution prerequisites are available.</Text>
        <InputField accessibilityLabel="Type RESTORE to confirm replacement" autoCapitalize="characters" autoCorrect={false} maxLength={7} disabled={m.state.busy} value={m.typed} onChangeText={m.setTyped} variant="outline" padding="inset" />
      </>}
      {m.dialog !== 'restore' && <>
        <Text style={body}>Direct backup creation is a UI preview in this build. Back up & reset remains unavailable until restoration readiness and maintenance safety are verified. No deletion can run from this sheet.</Text>
        <Text style={body}>Type RESET to confirm deletion when execution prerequisites are available.</Text>
        <InputField accessibilityLabel="Type RESET to confirm deletion" autoCapitalize="characters" autoCorrect={false} maxLength={5} disabled={m.state.busy} value={m.typed} onChangeText={m.setTyped} variant="outline" padding="inset" />
      </>}
      <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>Execution unavailable: {m.state.maintenanceUnavailable}</Text>
    </>}
    {m.state.busy && <Text accessibilityLiveRegion="polite" style={caption}>{m.state.phase}</Text>}
    {m.state.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{m.state.error}</Text>}
  </BottomSheet>;
}

const styles = StyleSheet.create({ footerActions: { gap: spacing.sm } });
