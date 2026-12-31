import { Text, View } from 'react-native';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { OptionRow } from '../../shared/ui/option-row';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { spacing, typographyTokens } from '../../shared/theme/tokens';
import { RestoreFlowContent } from './restore-flow-content';
import { ResetPreviewContent } from './reset-preview-content';
import { RESET_PREVIEW_SECONDS } from './reset-preview';
import { ImportFilePanel, ImportFlowContent } from './import-flow-content';
import type { useDataBackup } from './use-data-backup';
export function DataManagementSheet({ management: m, providerOptions, reduceMotion }: ReturnType<typeof useDataBackup>) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const form = m.dialog === 'restore' || m.resetDialog;
  const restore = m.restoreFlow;
  const importPreparation = m.dialog === 'import' && !m.importCommitting && !m.importResult && !m.state.importPreview;
  const importTitle = m.importResult ? 'Import result' : m.importCommitting ? 'Importing data' : m.state.importPreview ? 'Import preview' : 'Import data';
  const restoreTitle = restore.stage === 'result' ? 'Restore preview' : 'Restore backup';
  const resetTitle = m.resetExecuting ? 'Resetting data' : m.resetState.stage === 'countdown' ? 'Reset countdown'
    : m.resetState.stage === 'complete' ? 'Reset complete'
      : m.dialog === 'reset-app' ? 'Reset Your App' : 'Reset Your Data';
  const resetLabel = m.resetState.stage === 'countdown' ? 'Cancel'
    : m.resetState.stage === 'complete' ? 'Done' : m.dialog === 'reset-app' ? 'Reset App' : 'Reset Data';
  return <BottomSheet visible={m.visible} reduceMotion={reduceMotion} keyboardAvoiding headerGap="compact" contentGap={form ? 'roomy' : 'standard'}
    actionPresentation={form ? 'ghost' : 'end'} footerSpacing={form ? 'roomy' : 'standard'} footerPresentation={importPreparation ? 'edge-to-edge' : 'inset'} dismissLabel={m.dialog === 'restore' ? (restore.stage === 'result' && restore.complete ? 'Done' : restore.stage === 'source' && !restore.source || restore.stage === 'result' ? 'Cancel' : 'Back') : (m.dialog === 'import' && m.importResult) || (m.resetDialog && m.resetState.stage === 'complete') ? 'Done' : 'Cancel'} onDismiss={m.dismiss} onPressDismiss={m.pressDismiss}
    dismissDisabled={m.state.busy} backdropLabel="Cancel data management"
    title={m.dialog === 'restore' ? restoreTitle : m.dialog === 'export' ? 'Export data' : m.dialog === 'import' ? importTitle : resetTitle}
    footer={m.dialog === 'import' ? m.importCommitting ? undefined : m.importResult
      ? <Button label="Done" onPress={m.pressDismiss} width="full" />
      : m.state.importPreview
        ? <Button label="Import verified records" disabled={!m.canRunDeferred} onPress={m.confirmImport} width="full" />
        : <ImportFilePanel><Button label="Select File" tone="neutral" size="lg" disabled={!m.canRunDeferred} loading={m.state.busy} loadingLabel="Please wait…" onPress={m.pickImportFile} width="auto" /></ImportFilePanel>
      : m.dialog === 'export'
      ? <Button label="Choose folder & export" onPress={m.exportRecords} disabled={!m.canRunDeferred} width="full" />
      : m.dialog === 'restore'
        ? restore.stage === 'details' ? <Button label="Restore Data" onPress={m.authenticate}
            disabled={!m.canRestorePreview} loading={m.state.busy} width="full" />
          : restore.stage === 'result' ? <Button label={restore.complete ? 'Done' : 'Cancel'} onPress={m.pressDismiss} width="full" /> : undefined
        : m.resetDialog ? m.resetExecuting ? undefined : <View style={{ gap: spacing.md }}>
          {m.resetState.stage === 'countdown' && <Text
            accessibilityElementsHidden={m.resetHold.holding} importantForAccessibility={m.resetHold.holding ? 'no' : 'auto'}
            style={[body, { color: colors.destructive, textAlign: 'center', opacity: m.resetHold.holding ? 0 : 1 }]}>
            {`Hold the button for ${RESET_PREVIEW_SECONDS} seconds to confirm`}
          </Text>}
          <Button label={resetLabel}
          tone={m.resetState.stage === 'complete' ? 'neutral' : 'destructive'}
          variant={m.resetState.stage === 'countdown' ? 'outline' : 'filled'}
          disabled={m.resetState.stage === 'confirm' ? !m.canStartResetPreview : m.state.busy}
          onPress={m.resetState.stage === 'confirm' ? m.startResetPreview : m.pressDismiss} width="full" />
        </View> : undefined}>
    {m.resetDialog ? <ResetPreviewContent processing={m.resetExecuting} eligible={m.canExecute} completeApp={m.dialog === 'reset-app'} state={m.resetState} hold={m.resetHold}
      detailsExpanded={m.resetDetails} onToggleDetails={m.toggleResetDetails} /> : m.dialog === 'import' ? <ImportFlowContent management={m} /> : m.dialog === 'export' ? <><OptionRow profile="emphasis" label="CSV" selected={m.format === 'csv'} disabled={!m.canRunDeferred} onPress={() => m.setFormat('csv')} />
      <OptionRow profile="emphasis" label="JSON" selected={m.format === 'json'} disabled={!m.canRunDeferred} onPress={() => m.setFormat('json')} />
      <OptionRow profile="emphasis" label="Excel (.xlsx)" selected={m.format === 'xlsx'} disabled={!m.canRunDeferred} onPress={() => m.setFormat('xlsx')} /><Text style={caption}>Export contains unencrypted, sensitive financial records, including accounts, ledger history and financial evidence. Anyone with access to the selected folder may read them. Choose a trusted location. Export is not an encrypted backup and cannot be restored by this app. The app does not upload or sync automatically. Your chosen OS provider may transfer the file.</Text></> : m.dialog === 'restore' ? <RestoreFlowContent management={m} providerOptions={providerOptions} /> : null}
    {m.state.busy && !m.resetExecuting && <Text accessibilityLiveRegion="polite" style={caption}>{m.state.phase}</Text>}
    {m.state.error && <Text accessibilityRole="alert" style={[body, { color: colors.destructive }]}>{m.state.error}</Text>}
  </BottomSheet>;
}

