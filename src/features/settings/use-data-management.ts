import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { initialRestoreFlow, reduceRestoreFlow, requiresRestorePassword, restoreLocationRows, type RestoreSource } from './restore-flow';
import { AppState } from 'react-native';
import { createResetHold } from '../../data/maintenance/reset-hold';
import { resetOperationForDialog } from './reset-integration';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { maintenanceDisclosure, type ManagementState } from '../../data/maintenance/management-session';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { reloadAccountGroupsAfterMaintenance } from '../accounts/use-account-groups';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { initialPasswordVisibility, reducePasswordVisibility } from './backup-password-visibility';
import { nativeMaintenanceUnavailable } from '../../data/maintenance/availability';
import type { RecordFileFormat } from '../../data/records/formats';
import type { MaintenanceKind } from '../../data/maintenance/preference-policy';
const unavailable: ManagementState = Object.freeze({ busy: false, phase: 'Account storage unavailable.', error: null, preview: null, maintenanceUnavailable: nativeMaintenanceUnavailable() });
const noSubscribe = () => () => {};
const idle = () => unavailable;
type Dialog = MaintenanceKind | 'export' | 'import' | 'copy' | null;
export function useDataManagement(backupBusy: boolean) {
  const selected = useV10AccountsSelection(), navigation = useNavigation();
  const session = selected.status === 'selected' ? selected.management : null;
  const canRunDeferred = session?.executionAvailable === true;
  const state = useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? idle, session?.getSnapshot ?? idle);
  const [dialog, setDialog] = useState<Dialog>(null), [artifactId, setArtifactId] = useState<string | null>(null);
  const { tap, soft, reloadAfterMaintenance: reloadHaptics } = useHapticFeedback();
  const { reloadAfterMaintenance: reloadTheme } = useAppTheme();
  const { reloadAfterMaintenance: reloadCurrency } = useCurrencyPreferences();
  const reset = selected.status === 'selected' ? selected.reset : null;
  const synchronizationPending = useRef(false);
  const [resetFailed, setResetFailed] = useState(false);
  const [resetEligible, setResetEligible] = useState(false), [resetExecuting, setResetExecuting] = useState(false), [resetCompleted, setResetCompleted] = useState(false);
  const resetRef = useRef(reset), executeRef = useRef<(token: object) => void>(() => {}); resetRef.current = reset;
  const holdReadiness = useRef<() => boolean>(() => false), softRef = useRef(soft);
  softRef.current = soft;
  const hold = useMemo(() => createResetHold({
    now: () => performance.now(),
    schedule: (callback, delayMs) => {
      const timer = setTimeout(callback, delayMs);
      return () => clearTimeout(timer);
    },
    active: () => holdReadiness.current(), binding: () => resetRef.current?.getBinding() ?? null,
    soft: () => softRef.current(), confirmed: token => executeRef.current(token),
  }), []);
  const resetPreview = useMemo(() => ({
    cancel: hold.invalidate,
    start(canContinue: () => boolean) { return canContinue() && hold.arm(); },
  }), [hold]);
  const holdState = useSyncExternalStore(hold.subscribe, hold.getSnapshot, hold.getSnapshot);
  const resetState = {
    stage: holdState.phase === 'confirm' ? 'confirm' as const : resetCompleted ? 'complete' as const : 'countdown' as const,
    seconds: holdState.seconds,
  };
  const resetDialog = resetOperationForDialog(dialog) !== null;
  useEffect(() => { hold.invalidate(); }, [dialog, session, hold]);
  const [restoreFlow, dispatchRestore] = useReducer(reduceRestoreFlow, initialRestoreFlow);
  const [passwordVisibility, dispatchPasswordVisibility] = useReducer(reducePasswordVisibility, initialPasswordVisibility);
  const [importResult, setImportResult] = useState<'success' | 'failure' | null>(null);
  const [importCommitting, setImportCommitting] = useState(false);
  const [importRequirements, setImportRequirements] = useState(false);
  const [resetDetails, setResetDetails] = useState(false);
  const [importSampleSaved, setImportSampleSaved] = useState(false);
  const [format, updateFormat] = useState<RecordFileFormat>('json');
  const [password, updatePassword] = useState(''), [typed, setTyped] = useState('');
  const [copyConfirmed, setCopyConfirmed] = useState(false);
  const secret = useRef(''), focused = useRef(false), submitted = useRef(false), generation = useRef(0);
  const setPassword = (value: string) => { secret.current = value; updatePassword(value); };
  const clear = useCallback(() => { dispatchPasswordVisibility({ type: 'reset' }); generation.current++; resetRef.current?.invalidate(); setResetEligible(false); setResetCompleted(false); setResetFailed(false); resetPreview.cancel(); setImportResult(null); setImportCommitting(false); setImportRequirements(false); setImportSampleSaved(false); dispatchRestore({ type: 'reset' }); setCopyConfirmed(false); secret.current = ''; updatePassword(''); setTyped(''); setArtifactId(null); setDialog(null); }, [resetPreview]);
  useFocusEffect(useCallback(() => { focused.current = true; return () => { focused.current = false; clear(); session?.clearPreview(); }; }, [clear, session]));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') resetPreview.cancel();
    });
    return () => { subscription.remove(); resetPreview.cancel(); };
  }, [resetPreview]);
  useEffect(() => {
    if (dialog !== 'restore' || restoreFlow.stage !== 'result') return;
    const subscription = AppState.addEventListener('change', next => { if (next !== 'active') { clear(); session?.clearPreview(); } });
    return () => subscription.remove();
  }, [dialog, restoreFlow.stage, clear, session]);
  useEffect(() => {
    if (backupBusy || state.busy || !resetDialog) resetPreview.cancel();
  }, [backupBusy, state.busy, resetDialog, resetPreview]);
  useEffect(() => {
    if (dialog !== 'restore' || restoreFlow.stage !== 'result' || restoreFlow.complete) return;
    const timer = setTimeout(() => {
      if (focused.current && navigation.isFocused() && AppState.currentState === 'active' && !!session && !session.getSnapshot().busy && !backupBusy) dispatchRestore({ type: 'finish' });
      else { clear(); session?.clearPreview(); }
    }, 1500);
    return () => clearTimeout(timer);
  }, [dialog, restoreFlow.stage, restoreFlow.complete, navigation, session, clear, backupBusy]);
  const admitted = () => focused.current && navigation.isFocused() && !!session && !backupBusy && !state.busy && !session.getSnapshot().busy && !submitted.current && !resetExecuting;
  holdReadiness.current = () => resetDialog && admitted() && AppState.currentState === 'active';
  const synchronize = async () => {
    synchronizationPending.current = true;
    // Drain every reader before releasing the write barrier, including failures.
    const outcomes = await Promise.allSettled([reloadTheme(), reloadCurrency(), reloadHaptics(), reloadAccountGroupsAfterMaintenance()]);
    if (outcomes.some(result => result.status === 'rejected')) throw new Error('Preference synchronization incomplete');
    synchronizationPending.current = false;
  };
  const synchronizeRef = useRef(synchronize); synchronizeRef.current = synchronize;
  useFocusEffect(useCallback(() => reset?.bindLiveSynchronization(() => synchronizeRef.current()), [reset]));
  const open = (kind: Exclude<Dialog, null>) => { if (admitted() && dialog === null) {
    tap(); session?.clearPreview(); setTyped(''); setResetDetails(false); setResetCompleted(false); setResetFailed(false); setResetEligible(false); setDialog(kind);
    const operation = resetOperationForDialog(kind), issued = generation.current;
    if (synchronizationPending.current) {
      submitted.current = true; setResetExecuting(true);
      void reset?.resume().then(ok => { if (generation.current === issued && focused.current) { setResetCompleted(ok); setResetFailed(!ok); } })
        .catch(() => { if (generation.current === issued && focused.current) setResetFailed(true); })
        .finally(() => { submitted.current = false; setResetExecuting(false); });
      return;
    }
    if (operation && reset) void reset.prepare(operation).then(ok => { if (generation.current === issued && focused.current) setResetEligible(ok); });
  } };
  executeRef.current = token => {
    if (!reset || !resetEligible || !admitted()) return;
    submitted.current = true; setResetExecuting(true); const issued = generation.current;
    void reset.execute(token).then(async ok => {
      if (ok && dialog === 'reset-app') { synchronizationPending.current = true; await synchronize(); }
      if (generation.current === issued && focused.current) { setResetCompleted(ok); setResetFailed(!ok); }
    }).catch(() => { if (generation.current === issued && focused.current) { setResetCompleted(false); setResetFailed(true); } })
      .finally(() => { submitted.current = false; setResetExecuting(false); setResetEligible(false); });
  };
  const restorePasswordRequired = requiresRestorePassword(restoreFlow);
  const passwordActive = (dialog === 'copy' || (dialog === 'restore' && restorePasswordRequired)) && !state.busy && !backupBusy && !copyConfirmed && !state.preview;
  const dismiss = () => { if (state.busy || submitted.current) return false; clear(); session?.clearPreview(); return true; };
  const backRestore = () => {
    if (state.busy || submitted.current) return;
    if (restoreFlow.stage === 'result' || (restoreFlow.stage === 'source' && !restoreFlow.source)) { dismiss(); return; }
    secret.current = ''; updatePassword(''); dispatchPasswordVisibility({ type: 'reset' });
    session?.clearPreview();
    setArtifactId(null); dispatchRestore({ type: 'reset' });
  };
  const inspectSelectedBackup = async (id: string, source: RestoreSource, issued: number) => {
    if (!session || !focused.current || !navigation.isFocused() || generation.current !== issued) return;
    const candidate = await session.inspectRestore(id);
    if (candidate && focused.current && navigation.isFocused() && generation.current === issued) {
      setArtifactId(candidate.artifactId); dispatchRestore({ type: 'details', source, candidate });
    }
  };
  return {
    restoreFlow, restorePasswordRequired,
    restoreLocationRows: restoreLocationRows(restoreFlow.source),
    chooseRestoreSource: (source: 'local') => {
      if (!canRunDeferred || !admitted() || !session || dialog !== 'restore' || restoreFlow.stage !== 'source') return;
      tap(); session.clearPreview(); setArtifactId(null);
      dispatchRestore({ type: 'source', source });
      submitted.current = true;
      void session.inspectLocalBackups().finally(() => { submitted.current = false; });
    },
    state: resetExecuting ? { ...state, busy: true, phase: 'Resetting data…' } : resetFailed ? { ...state, error: 'Reset could not be verified. Close this sheet and retry.' } : state, dialog, artifactId, password, typed, setTyped, setPassword, copyConfirmed,
    resetState, resetDialog, resetExecuting,
    resetDetails, toggleResetDetails: () => {
      if (resetDialog && resetState.stage === 'confirm' && admitted()) { tap(); setResetDetails(value => !value); }
    },
    resetHold: { progress: holdState.progress, holding: holdState.phase === 'holding',
      press: hold.press, release: hold.release, move: hold.move },
    canStartResetPreview: resetDialog && resetState.stage === 'confirm' && resetEligible && admitted(),
    startResetPreview: () => {
      if (!resetDialog || !resetEligible || !admitted() || !session || AppState.currentState !== 'active') return;
      if (resetPreview.start(() => focused.current && navigation.isFocused() && AppState.currentState === 'active'
        && !session.getSnapshot().busy && !submitted.current)) tap();
    },
    format, setFormat: (value: RecordFileFormat) => { if (admitted() && dialog === 'export' && value !== format) { tap(); updateFormat(value); } },
    passwordFocused: passwordActive && passwordVisibility.active === 'password',
    showPassword: passwordActive && passwordVisibility.active === 'password' && passwordVisibility.revealed,
    focusPassword: () => { if (admitted() && passwordActive) dispatchPasswordVisibility({ type: 'focus', field: 'password' }); },
    blurPassword: () => dispatchPasswordVisibility({ type: 'blur', field: 'password' }),
    togglePasswordVisibility: () => { if (admitted() && passwordActive && passwordVisibility.active === 'password') { tap(); dispatchPasswordVisibility({ type: 'toggle', field: 'password' }); } },
    visible: dialog !== null, canOpen: !!session && !backupBusy && !state.busy,
    canRunDeferred,
    canPreview: canRunDeferred && !!session && !backupBusy && !state.busy && !!artifactId && password.length >= 12 && password.length <= 256,
    canRestorePreview: canRunDeferred && !!session && !backupBusy && !state.busy && !!artifactId && restoreFlow.candidate?.artifactId === artifactId && restorePasswordRequired && password.length >= 12 && password.length <= 256,
    // No native destructive capability is issued. A UI string/checkbox cannot override this.
    canExecute: resetEligible, canBackUpReset: false,
    disclosure: dialog && dialog !== 'export' && dialog !== 'import' && dialog !== 'copy' ? maintenanceDisclosure(dialog) : '',
    importResult, importCommitting, importRequirements, importSampleSaved,
    // Present the sheet before initiating any native file picker.
    openImport: () => open('import'),
    toggleImportRequirements: () => {
      if (admitted() && dialog === 'import' && !state.importPreview && !importResult) {
        tap(); setImportRequirements(value => !value);
      }
    },
    downloadImportSample: () => {
      if (!canRunDeferred || !admitted() || !session || dialog !== 'import' || state.importPreview || importResult) return;
      tap(); setImportSampleSaved(false); submitted.current = true;
      const issued = generation.current;
      void session.saveImportSample().then(ok => {
        if (focused.current && navigation.isFocused() && generation.current === issued) setImportSampleSaved(ok);
      }).finally(() => { submitted.current = false; });
    },
    pickImportFile: () => {
      if (!canRunDeferred || !admitted() || !session || dialog !== 'import' || state.importPreview || importResult) return;
      tap(); submitted.current = true;
      void session.prepareImport().finally(() => { submitted.current = false; });
    },
    backImport: () => {
      if (!admitted() || dialog !== 'import' || !state.importPreview || importResult) return;
      tap(); session?.clearPreview(); setImportSampleSaved(false);
    },
    pickBackup: () => {
      if (!canRunDeferred || !admitted() || !session || dialog !== 'restore' || restoreFlow.stage !== 'source') return;
      tap(); dispatchPasswordVisibility({ type: 'reset' }); submitted.current = true; const issued = generation.current;
      void session.pickBackup().then(id => { if (id) return inspectSelectedBackup(id, 'file', issued); }).finally(() => { submitted.current = false; });
    },
    openCopy: (filename: string) => {
      if (!admitted() || dialog !== null || !/^[a-f0-9]{32}\.tkmoneybackup$/.test(filename)) return false;
      tap(); clear(); session?.clearPreview(); setArtifactId(filename.slice(0, 32)); setDialog('copy'); return true;
    },
    copyBackup: () => {
      if (!canRunDeferred || !admitted() || !session || !artifactId || (dialog !== 'copy' && dialog !== 'restore') || secret.current.length < 12 || secret.current.length > 256 || copyConfirmed) return;
      tap(); dispatchPasswordVisibility({ type: 'reset' }); submitted.current = true; const issued = generation.current;
      const pass = secret.current; secret.current = ''; updatePassword('');
      void session.copyBackup(artifactId, pass).then(ok => {
        if (dialog === 'copy' && focused.current && generation.current === issued) setCopyConfirmed(ok);
      }).finally(() => { submitted.current = false; });
    },
    confirmImport: () => {
      if (!canRunDeferred || !admitted() || dialog !== 'import' || !session || !state.importPreview || importResult) return;
      tap(); submitted.current = true; setImportCommitting(true);
      const issued = generation.current;
      void session.confirmImport(true, state.importPreview).then(ok => {
        if (focused.current && navigation.isFocused() && generation.current === issued && session.getSnapshot().phase !== 'Import preview changed.') setImportResult(ok ? 'success' : 'failure');
      }).finally(() => {
        if (generation.current === issued) setImportCommitting(false);
        submitted.current = false;
      });
    },
    openRestore: () => open('restore'), openExport: () => open('export'),
    openFinancialReset: () => open('reset-financial'), openAppReset: () => open('reset-app'),
    selectArtifact: (filename: string) => {
      if (!canRunDeferred || !admitted() || !session || dialog !== 'restore' || restoreFlow.stage !== 'source' || !/^[a-f0-9]{32}\.tkmoneybackup$/.test(filename) || !session.getSnapshot().restoreInventory?.some(file => file.id === filename)) return;
      tap(); dispatchPasswordVisibility({ type: 'reset' }); session.clearPreview(); submitted.current = true; const issued = generation.current;
      void inspectSelectedBackup(filename.slice(0, 32), 'local', issued).finally(() => { submitted.current = false; });
    },
    dismiss,
    pressDismiss: () => { if (focused.current && navigation.isFocused() && dialog !== null && !state.busy && !submitted.current) { tap(); if (dialog === 'restore') backRestore(); else dismiss(); } },
    authenticate: () => {
      if (!canRunDeferred || !admitted() || !session || !artifactId || dialog !== 'restore' || restoreFlow.stage !== 'details' || restoreFlow.candidate?.artifactId !== artifactId || !restorePasswordRequired || secret.current.length < 12 || secret.current.length > 256) return;
      tap(); dispatchPasswordVisibility({ type: 'reset' }); submitted.current = true; const pass = secret.current; secret.current = ''; updatePassword('');
      const issued = generation.current;
      void session.previewRestore(artifactId, pass, restoreFlow.candidate.digest).then(ok => {
        if (ok && focused.current && generation.current === issued && navigation.isFocused() && AppState.currentState === 'active') {
          const verified = session.getSnapshot();
          if (verified.preview?.artifactId === artifactId && verified.preview.digest === restoreFlow.candidate?.digest && !verified.busy) dispatchRestore({ type: 'verified' });
        }
      }).finally(() => { submitted.current = false; });
    },
    exportRecords: () => {
      if (!canRunDeferred || !admitted() || !session || dialog !== 'export') return;
      tap(); submitted.current = true; clear();
      void session.exportRecords(true, format).finally(() => { submitted.current = false; });
    },
  };
}
