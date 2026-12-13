import { Text } from 'react-native';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { OptionRow } from '../../shared/ui/option-row';
import { SelectionRow } from '../../shared/ui/selection-row';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { RestoreFlowContent } from './restore-flow-content';
import { ResetPreviewContent } from './reset-preview-content';
import type { useDataBackup } from './use-data-backup';
export function DataManagementSheet({ management: m, state, providerOptions, reduceMotion }: ReturnType<typeof useDataBackup>) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const form = m.dialog === 'restore' || m.resetDialog;
  const restore = m.restoreFlow;
  const restoreTitle = restore.stage === 'accounts' ? 'Select accounts' : restore.stage === 'result' ? 'Restore preview' : 'Restore backup';
  const resetTitle = m.resetState.stage === 'countdown' ? 'Reset countdown'
    : m.resetState.stage === 'complete' ? 'Reset preview'
      : m.dialog === 'reset-app' ? 'Reset Your App' : 'Reset Your Data';
  const resetLabel = m.resetState.stage === 'countdown' ? 'Cancel'
    : m.resetState.stage === 'complete' ? 'Done' : m.dialog === 'reset-app' ? 'Reset App' : 'Reset Data';
  return <BottomSheet visible={m.visible} reduceMotion={reduceMotion} keyboardAvoiding headerGap="compact" contentGap={form ? 'roomy' : 'standard'}
    actionPresentation={form ? 'ghost' : 'end'} footerSpacing={form ? 'roomy' : 'standard'} dismissLabel={m.dialog === 'restore' ? (restore.stage === 'result' && restore.complete ? 'Done' : restore.stage === 'source' && !restore.source || restore.stage === 'result' ? 'Cancel' : 'Back') : m.resetDialog && m.resetState.stage === 'complete' ? 'Done' : 'Cancel'} onDismiss={m.dismiss} onPressDismiss={m.pressDismiss}
    dismissDisabled={m.state.busy} backdropLabel="Cancel data management"
    title={m.dialog === 'restore' ? restoreTitle : m.dialog === 'export' ? 'Export data' : m.dialog === 'import' ? 'Import data' : resetTitle}
    footer={m.dialog === 'import' ? <Button label="Import verified records" disabled={!m.state.importPreview || !m.canOpen} onPress={m.confirmImport} width="full" /> : m.dialog === 'export'
      ? <Button label="Choose folder & export" onPress={m.exportRecords} disabled={!m.canOpen} width="full" />
      : m.dialog === 'restore'
        ? restore.stage === 'details' ? <Button label="Continue" onPress={restore.source === 'sample' ? m.continueSampleRestore : m.authenticate}
            disabled={restore.source === 'sample' ? !m.canOpen : !m.canPreview} loading={m.state.busy} width="full" />
          : restore.stage === 'accounts' ? <Button label="Restore Data" onPress={m.startRestorePreview} disabled={!m.canStartRestorePreview} width="full" />
            : restore.stage === 'result' ? <Button label={restore.complete ? 'Done' : 'Cancel'} onPress={m.pressDismiss} width="full" /> : undefined
        : m.resetDialog ? <Button label={resetLabel}
          tone={m.resetState.stage === 'complete' ? 'neutral' : 'destructive'}
          variant={m.resetState.stage === 'countdown' ? 'outline' : 'filled'}
          disabled={m.resetState.stage === 'confirm' ? !m.canStartResetPreview : m.state.busy}
          onPress={m.resetState.stage === 'confirm' ? m.startResetPreview : m.pressDismiss} width="full" /> : undefined}>
    {m.resetDialog ? <ResetPreviewContent completeApp={m.dialog === 'reset-app'} state={m.resetState} disclosure={m.disclosure} /> : m.dialog === 'import' ? <>
      <Text style={body}>Only TK Money v2 active Cash accounts with zero or one opening entry are supported. Unsupported records are rejected. Import adds accounts through existing financial commands; it never replaces existing accounts. Review duplicates and confirm explicitly.</Text>
      <Card>
      <SelectionRow label="Accounts to add" value={m.state.importPreview ? String(m.state.importPreview.accounts) : 'Unavailable'} showChevron={false} />
      {m.state.importPreview?.items.map((item, index) => <SelectionRow key={index} label={item.name} value={item.amount + ' ' + item.currency} separator showChevron={false} />)}
      <SelectionRow label="Duplicates to skip" value={m.state.importPreview ? String(m.state.importPreview.duplicates) : 'Unavailable'} separator showChevron={false} />
      </Card>
    </> : m.dialog === 'export' ? <><OptionRow profile="emphasis" label="CSV" selected={m.format === 'csv'} disabled={!m.canOpen} onPress={() => m.setFormat('csv')} />
      <OptionRow profile="emphasis" label="JSON" selected={m.format === 'json'} disabled={!m.canOpen} onPress={() => m.setFormat('json')} />
      <OptionRow profile="emphasis" label="Excel (.xlsx)" selected={m.format === 'xlsx'} disabled={!m.canOpen} onPress={() => m.setFormat('xlsx')} /><Text style={caption}>Export contains unencrypted, sensitive financial records, including accounts, ledger history and financial evidence. Anyone with access to the selected folder may read them. Choose a trusted location. Export is not an encrypted backup and cannot be restored by this app. The app does not upload or sync automatically. Your chosen OS provider may transfer the file.</Text></> : m.dialog === 'restore' ? <RestoreFlowContent management={m} state={state} providerOptions={providerOptions} /> : null}
    {m.state.busy && <Text accessibilityLiveRegion="polite" style={caption}>{m.state.phase}</Text>}
    {m.state.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{m.state.error}</Text>}
  </BottomSheet>;
}

