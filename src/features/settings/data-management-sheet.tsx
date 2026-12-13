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
    title={m.dialog === 'restore' ? 'Restore backup' : m.dialog === 'export' ? 'Export data' : m.dialog === 'reset-financial' ? 'Reset financial data' : 'Reset entire app'}
    footer={m.dialog === 'export'
      ? <Button label="Choose folder & export" onPress={m.exportRecords} disabled={!m.canOpen} width="full" />
      : m.dialog === 'restore'
        ? m.state.preview
          ? <Button label="Replace data with backup" tone="destructive" disabled={!m.canExecute || m.typed !== 'RESTORE'} onPress={() => {}} width="full" />
          : <Button label="Authenticate & preview backup" onPress={m.authenticate} disabled={!m.canPreview} width="full" />
        : <>
          <Button label="Back up & reset" disabled={!m.canBackUpReset || m.typed !== 'RESET'} onPress={() => {}} width="full" />
          <Button label="Reset without backup" tone="destructive" disabled={!m.canExecute || m.typed !== 'RESET'} onPress={() => {}} width="full" />
        </>}>
    {m.dialog === 'export' ? <Text style={body}>Export contains unencrypted, sensitive financial records, including accounts, ledger history and financial evidence. Anyone with access to the selected folder may read them. Choose a trusted location. Export is not an encrypted backup and cannot be restored by this app. The app does not upload or sync automatically. Your chosen OS provider may transfer the file.</Text> : <>
      <Text style={body}>{m.disclosure}</Text>
      {m.dialog === 'restore' && !m.state.preview && <>
        <Text style={body}>Select a finalized backup in this app’s private storage. Enter its original password. Authentication is followed by isolated financial reconstruction; active data remains unchanged.</Text>
        {state.history.filter(file => file.status !== 'incomplete').map(file => <SelectionRow key={file.id} label={file.id}
          value={file.id === m.artifactId + '.tkmoneybackup' ? 'Selected' : undefined} onPress={() => m.selectArtifact(file.id)} />)}
        <Text style={body}>{state.history.some(file => file.status !== 'incomplete') ? 'Saved files are untrusted until verified.' : 'No finalized local backup observed. Create a backup or refresh Storage information.'}</Text>
        <InputField accessibilityLabel="Restore backup password" secureTextEntry autoCapitalize="none" autoCorrect={false}
          maxLength={256} value={m.password} onChangeText={m.setPassword} variant="outline" padding="inset" />
      </>}
      {m.state.preview && m.dialog === 'restore' && <>
        <SelectionRow label="Verified backup creation time" value={m.state.preview.createdAt} showChevron={false} />
        <SelectionRow label="Schema version" value={String(m.state.preview.schemaVersion)} showChevron={false} />
        <SelectionRow label="Accounts in backup" value={String(m.state.preview.accountCount)} showChevron={false} />
        <SelectionRow label="Verified financial records" value={String(m.state.preview.recordCount)} showChevron={false} />
        <SelectionRow label="Encrypted artifact bytes" value={String(m.state.preview.bytes)} showChevron={false} />
        <Text style={body}>Verified artifact SHA-256: {m.state.preview.digest}</Text>
        <Text style={body}>Type RESTORE to confirm replacement when execution prerequisites are available.</Text>
        <InputField accessibilityLabel="Type RESTORE to confirm replacement" autoCapitalize="characters" autoCorrect={false} maxLength={7} value={m.typed} onChangeText={m.setTyped} variant="outline" padding="inset" />
      </>}
      {m.dialog !== 'restore' && <>
        <Text style={body}>Local backup creation is available. Back up & reset remains unavailable until restoration readiness and maintenance safety are verified. No deletion can run from this sheet.</Text>
        <Text style={body}>Type RESET to confirm deletion when execution prerequisites are available.</Text>
        <InputField accessibilityLabel="Type RESET to confirm deletion" autoCapitalize="characters" autoCorrect={false} maxLength={5} value={m.typed} onChangeText={m.setTyped} variant="outline" padding="inset" />
      </>}
      <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>Execution unavailable: {m.state.maintenanceUnavailable}</Text>
    </>}
    {m.state.busy && <Text accessibilityLiveRegion="polite" style={body}>{m.state.phase}</Text>}
    {m.state.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{m.state.error}</Text>}
  </BottomSheet>;
}
