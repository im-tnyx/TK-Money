import { Text } from 'react-native';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { SelectionRow } from '../../shared/ui/selection-row';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import type { useDataBackup } from './use-data-backup';
export function DataManagementSheet({ management: m, state, reduceMotion }: ReturnType<typeof useDataBackup>) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.secondary, fontStyle('400'), { color: colors.textPrimary }];
  return <BottomSheet visible={m.visible} reduceMotion={reduceMotion} keyboardAvoiding dismissLabel="Cancel" onDismiss={m.dismiss}
    dismissDisabled={m.state.busy} backdropLabel="Cancel data management"
    title={m.dialog === 'restore' ? 'Restore' : m.dialog === 'export' ? 'Export data' : m.dialog === 'import' ? 'Import data' : m.dialog === 'reset-financial' ? 'Reset contents only' : 'Complete reset'}
    footer={m.dialog === 'import' ? <Button label="Import verified records" disabled={!m.state.importPreview || m.state.busy} onPress={m.confirmImport} width="full" /> : m.dialog === 'export'
      ? <Button label="Choose folder & export" onPress={m.exportRecords} disabled={!m.canOpen} width="full" />
      : m.dialog === 'restore'
        ? m.state.preview
          ? <Button label="Replace data with backup" tone="destructive" disabled={!m.canExecute || m.typed !== 'RESTORE'} onPress={() => {}} width="full" />
          : <Button label="Authenticate & preview backup" onPress={m.authenticate} disabled={!m.canPreview} width="full" />
        : <>
          <Button label="Back up & reset" disabled={!m.canBackUpReset || m.typed !== 'RESET'} onPress={() => {}} width="full" />
          <Button label="Reset without backup" tone="destructive" disabled={!m.canExecute || m.typed !== 'RESET'} onPress={() => {}} width="full" />
        </>}>
    {m.dialog === 'import' ? <>
      <Text style={body}>Only TK Money v2 active Cash accounts with zero or one opening entry are supported. Unsupported records are rejected. Import adds accounts through existing financial commands; it never replaces existing accounts. Review duplicates and confirm explicitly.</Text>
      <SelectionRow label="Accounts to add" value={m.state.importPreview ? String(m.state.importPreview.accounts) : 'Unavailable'} showChevron={false} />
      {m.state.importPreview?.items.map((item, index) => <SelectionRow key={index} label={item.name} value={item.amount + ' ' + item.currency} showChevron={false} />)}
      <SelectionRow label="Duplicates to skip" value={m.state.importPreview ? String(m.state.importPreview.duplicates) : 'Unavailable'} showChevron={false} />
    </> : m.dialog === 'export' ? <><SelectionRow label="CSV" value={m.format === 'csv' ? 'Selected' : undefined} onPress={() => m.setFormat('csv')} /><SelectionRow label="JSON" value={m.format === 'json' ? 'Selected' : undefined} onPress={() => m.setFormat('json')} /><SelectionRow label="Excel (.xlsx)" value={m.format === 'xlsx' ? 'Selected' : undefined} onPress={() => m.setFormat('xlsx')} /><Text style={body}>Export contains unencrypted, sensitive financial records, including accounts, ledger history and financial evidence. Anyone with access to the selected folder may read them. Choose a trusted location. Export is not an encrypted backup and cannot be restored by this app. The app does not upload or sync automatically. Your chosen OS provider may transfer the file.</Text></> : <>
      <Text style={body}>{m.disclosure}</Text>
      {m.dialog === 'restore' && !m.state.preview && <>
        <Text style={body}>Select a finalized private backup or choose an encrypted file using the system picker. Enter its original password. Authentication is followed by isolated financial reconstruction; active data remains unchanged.</Text>
        <Button label="Choose backup file" onPress={m.pickBackup} disabled={m.state.busy} variant="outline" />
        <Button label="Save encrypted portable copy" onPress={m.copyBackup} disabled={!m.canPreview} variant="outline" />
        {state.history.filter(file => file.status !== 'incomplete').map(file => <SelectionRow key={file.id} label={file.id}
          value={file.id === m.artifactId + '.tkmoneybackup' ? 'Selected' : undefined} onPress={() => m.selectArtifact(file.id)} />)}
        <Text style={body}>{state.history.some(file => file.status !== 'incomplete') ? 'Saved files are untrusted until verified.' : 'No finalized local backup observed. Create a backup or refresh Storage information.'}</Text>
        <InputField accessibilityLabel="Restore backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
          disabled={m.state.busy} maxLength={256} value={m.password} onChangeText={m.setPassword} variant="outline" padding="inset" />
      </>}
      {m.state.preview && m.dialog === 'restore' && <>
        <SelectionRow label="Verified backup creation time" value={m.state.preview.createdAt} showChevron={false} />

        <SelectionRow label="Accounts in backup" value={String(m.state.preview.accountCount)} showChevron={false} />
        <SelectionRow label="Verified financial records" value={String(m.state.preview.recordCount)} showChevron={false} />
        <SelectionRow label="Encrypted artifact bytes" value={String(m.state.preview.bytes)} showChevron={false} />

        <Text style={body}>Type RESTORE to confirm replacement when execution prerequisites are available.</Text>
        <InputField accessibilityLabel="Type RESTORE to confirm replacement" autoCapitalize="characters" autoCorrect={false} maxLength={7} value={m.typed} onChangeText={m.setTyped} variant="outline" padding="inset" />
      </>}
      {m.dialog !== 'restore' && <>
        <Text style={body}>{state.availability.status === 'ready' ? 'Encrypted backup creation is available. ' : 'Backup creation is unavailable or has not been checked on this device. '}Back up & reset remains unavailable until restoration readiness and maintenance safety are verified. No deletion can run from this sheet.</Text>
        <Text style={body}>Type RESET to confirm deletion when execution prerequisites are available.</Text>
        <InputField accessibilityLabel="Type RESET to confirm deletion" autoCapitalize="characters" autoCorrect={false} maxLength={5} value={m.typed} onChangeText={m.setTyped} variant="outline" padding="inset" />
      </>}
      <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>Execution unavailable: {m.state.maintenanceUnavailable}</Text>
    </>}
    {m.state.busy && <Text accessibilityLiveRegion="polite" style={body}>{m.state.phase}</Text>}
    {m.state.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{m.state.error}</Text>}
  </BottomSheet>;
}
