import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { initialRestoreFlow, reduceRestoreFlow, sampleRestoreAccounts, type RestoreSource } from './restore-flow';
import { AppState } from 'react-native';
import { createResetPreview } from './reset-preview';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { maintenanceDisclosure, type ManagementState } from '../../data/maintenance/management-session';
import { useHapticFeedback } from '../../platform/haptic-feedback';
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
  const state = useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? idle, session?.getSnapshot ?? idle);
  const [dialog, setDialog] = useState<Dialog>(null), [artifactId, setArtifactId] = useState<string | null>(null);
  const { tap } = useHapticFeedback();
  const resetPreview = useMemo(() => createResetPreview({
    now: () => performance.now(),
    schedule: (callback, delayMs) => {
      const timer = setTimeout(callback, delayMs);
      return () => clearTimeout(timer);
    },
  }), []);
  const resetState = useSyncExternalStore(resetPreview.subscribe, resetPreview.getSnapshot, resetPreview.getSnapshot);
  const resetDialog = dialog === 'reset-financial' || dialog === 'reset-app';
  const [restoreFlow, dispatchRestore] = useReducer(reduceRestoreFlow, initialRestoreFlow);
  const restoreAccounts = restoreFlow.source === 'sample' ? sampleRestoreAccounts : state.preview?.artifactId === artifactId ? state.restoreAccounts ?? [] : [];
  const restoreIds = restoreAccounts.map(account => account.id);
  const [passwordVisibility, dispatchPasswordVisibility] = useReducer(reducePasswordVisibility, initialPasswordVisibility);
  const [format, updateFormat] = useState<RecordFileFormat>('json');
  const [password, updatePassword] = useState(''), [typed, setTyped] = useState('');
  const [copyConfirmed, setCopyConfirmed] = useState(false);
  const secret = useRef(''), focused = useRef(false), submitted = useRef(false), generation = useRef(0);
  const setPassword = (value: string) => { secret.current = value; updatePassword(value); };
  const clear = useCallback(() => { dispatchPasswordVisibility({ type: 'reset' }); generation.current++; resetPreview.cancel(); dispatchRestore({ type: 'reset' }); setCopyConfirmed(false); secret.current = ''; updatePassword(''); setTyped(''); setArtifactId(null); setDialog(null); }, [resetPreview]);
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
  const admitted = () => focused.current && navigation.isFocused() && !!session && !backupBusy && !state.busy && !submitted.current;
  const open = (kind: Exclude<Dialog, null>) => { if (admitted() && dialog === null) { tap(); session?.clearPreview(); setTyped(''); setDialog(kind); } };
  const passwordActive = (dialog === 'copy' || (dialog === 'restore' && restoreFlow.stage === 'details' && restoreFlow.source !== 'sample')) && !state.busy && !backupBusy && !copyConfirmed && !state.preview;
  const dismiss = () => { if (state.busy || submitted.current) return false; clear(); session?.clearPreview(); return true; };
  const backRestore = () => {
    if (state.busy || submitted.current) return;
    if (restoreFlow.stage === 'result' || (restoreFlow.stage === 'source' && !restoreFlow.source)) { dismiss(); return; }
    secret.current = ''; updatePassword(''); dispatchPasswordVisibility({ type: 'reset' });
    session?.clearPreview();
    if (restoreFlow.stage === 'accounts') dispatchRestore({ type: 'back' });
    else { setArtifactId(null); dispatchRestore({ type: 'reset' }); }
  };
  return {
    restoreFlow, restoreAccounts,
    chooseRestoreSource: (source: RestoreSource) => {
      if (!admitted() || dialog !== 'restore' || restoreFlow.stage !== 'source') return;
      tap(); session?.clearPreview(); setArtifactId(null);
      dispatchRestore(source === 'sample' ? { type: 'details', source } : { type: 'source', source });
    },
    continueSampleRestore: () => {
      if (admitted() && dialog === 'restore' && restoreFlow.stage === 'details' && restoreFlow.source === 'sample') { tap(); dispatchRestore({ type: 'accounts', ids: restoreIds }); }
    },
    toggleRestoreAccount: (id: string) => { if (admitted() && dialog === 'restore' && restoreFlow.stage === 'accounts' && restoreIds.includes(id)) { tap(); dispatchRestore({ type: 'toggle', id, ids: restoreIds }); } },
    toggleAllRestoreAccounts: () => { if (admitted() && dialog === 'restore' && restoreFlow.stage === 'accounts' && restoreIds.length) { tap(); dispatchRestore({ type: 'toggle-all', ids: restoreIds }); } },
    toggleRestoreSettings: () => { if (admitted() && dialog === 'restore' && restoreFlow.stage === 'accounts') { tap(); dispatchRestore({ type: 'toggle-settings' }); } },
    canStartRestorePreview: dialog === 'restore' && restoreFlow.stage === 'accounts' && restoreFlow.selectedIds.length > 0 && restoreFlow.selectedIds.every(id => restoreIds.includes(id)) && admitted(),
    startRestorePreview: () => {
      if (!admitted() || dialog !== 'restore' || restoreFlow.stage !== 'accounts' || !restoreFlow.selectedIds.length || !restoreFlow.selectedIds.every(id => restoreIds.includes(id)) || AppState.currentState !== 'active') return;
      tap(); dispatchRestore({ type: 'start' });
    },
    state, dialog, artifactId, password, typed, setTyped, setPassword, copyConfirmed,
    resetState, resetDialog,
    canStartResetPreview: resetDialog && resetState.stage === 'confirm' && admitted(),
    startResetPreview: () => {
      if (!resetDialog || !admitted() || !session || AppState.currentState !== 'active') return;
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
    canPreview: !!session && !backupBusy && !state.busy && !!artifactId && password.length >= 12 && password.length <= 256,
    // No native destructive capability is issued. A UI string/checkbox cannot override this.
    canExecute: false, canBackUpReset: false,
    disclosure: dialog && dialog !== 'export' && dialog !== 'import' && dialog !== 'copy' ? maintenanceDisclosure(dialog) : '',
    openImport: () => { if (admitted() && session && dialog === null) { open('import'); submitted.current = true; void session.prepareImport().finally(() => { submitted.current = false; }); } },
    pickBackup: () => { if (admitted() && session && dialog === 'restore' && restoreFlow.stage === 'source') { tap(); dispatchPasswordVisibility({ type: 'reset' }); submitted.current = true; const issued = generation.current; void session.pickBackup().then(id => { if (focused.current && generation.current === issued && /^[a-f0-9]{32}$/.test(id)) { setArtifactId(id); dispatchRestore({ type: 'details', source: 'file' }); } }).catch(() => {}).finally(() => { submitted.current = false; }); } },
    openCopy: (filename: string) => {
      if (!admitted() || dialog !== null || !/^[a-f0-9]{32}\.tkmoneybackup$/.test(filename)) return false;
      tap(); clear(); session?.clearPreview(); setArtifactId(filename.slice(0, 32)); setDialog('copy'); return true;
    },
    copyBackup: () => {
      if (!admitted() || !session || !artifactId || (dialog !== 'copy' && dialog !== 'restore') || secret.current.length < 12 || secret.current.length > 256 || copyConfirmed) return;
      tap(); dispatchPasswordVisibility({ type: 'reset' }); submitted.current = true; const issued = generation.current;
      const pass = secret.current; secret.current = ''; updatePassword('');
      void session.copyBackup(artifactId, pass).then(ok => {
        if (dialog === 'copy' && focused.current && generation.current === issued) setCopyConfirmed(ok);
      }).finally(() => { submitted.current = false; });
    },
    confirmImport: () => { if (admitted() && dialog === 'import' && session && state.importPreview) { tap(); submitted.current = true; void session.confirmImport(true, state.importPreview).finally(() => { submitted.current = false; }); } },
    openRestore: () => open('restore'), openExport: () => open('export'),
    openFinancialReset: () => open('reset-financial'), openAppReset: () => open('reset-app'),
    selectArtifact: (filename: string) => { if (admitted() && dialog === 'restore' && restoreFlow.stage === 'source' && /^[a-f0-9]{32}\.tkmoneybackup$/.test(filename)) { tap(); dispatchPasswordVisibility({ type: 'reset' }); session?.clearPreview(); setArtifactId(filename.slice(0, 32)); dispatchRestore({ type: 'details', source: 'local' }); } },
    dismiss,
    pressDismiss: () => { if (focused.current && navigation.isFocused() && dialog !== null && !state.busy && !submitted.current) { tap(); if (dialog === 'restore') backRestore(); else dismiss(); } },
    authenticate: () => {
      if (!admitted() || !session || !artifactId || dialog !== 'restore' || restoreFlow.stage !== 'details' || restoreFlow.source === 'sample' || secret.current.length < 12 || secret.current.length > 256) return;
      tap(); dispatchPasswordVisibility({ type: 'reset' }); submitted.current = true; const pass = secret.current; secret.current = ''; updatePassword('');
      const issued = generation.current;
      void session.previewRestore(artifactId, pass).then(ok => {
        if (ok && focused.current && generation.current === issued) {
          const verified = session.getSnapshot();
          if (verified.preview?.artifactId === artifactId && verified.restoreAccounts) dispatchRestore({ type: 'accounts', ids: verified.restoreAccounts.map(account => account.id) });
        }
      }).finally(() => { submitted.current = false; });
    },
    exportRecords: () => {
      if (!admitted() || !session || dialog !== 'export') return;
      tap(); submitted.current = true; clear();
      void session.exportRecords(true, format).finally(() => { submitted.current = false; });
    },
  };
}
