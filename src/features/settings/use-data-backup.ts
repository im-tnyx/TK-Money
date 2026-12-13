import { Platform } from 'react-native';
import { humanBytes } from '../../shared/format/bytes';
import type { AutomaticSettings } from '../../data/automatic-backup/policy';
import { useAutomaticBackup } from './use-automatic-backup';
import { useDataManagement } from './use-data-management';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import type { BackupStatus } from '../../data/backup/session';
const unavailable: BackupStatus = Object.freeze({ availability: { status: 'unavailable' as const, message: 'Account storage unavailable. Resolve Account recovery or fully restart, then retry.' }, busy: false, phase: 'Account storage is unavailable. Fully restart or resolve Account recovery.',
  error: null, receipt: null, history: [], storage: null });
type BackupSheet = 'manual-destination' | 'frequency' | 'retention' | 'manage' | 'copy' | 'security' | 'options' | null;
const idle = () => unavailable;
const noSubscribe = () => () => {};
export function useDataBackup() {
  const router = useRouter(), navigation = useNavigation();
  const selected = useV10AccountsSelection();
  const session = selected.status === 'selected' ? selected.backup : null;
  const state = useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? idle, session?.getSnapshot ?? idle);
  const automatic = useAutomaticBackup();
  const management = useDataManagement(state.busy);
  const [visible, setVisible] = useState(false), [password, updatePassword] = useState(''), [confirmation, updateConfirmation] = useState('');
  const [sheet, setSheet] = useState<BackupSheet>(null);
  const secrets = useRef({ password: '', confirmation: '' });
  const setPassword = (value: string) => { secrets.current.password = value; updatePassword(value); };
  const setConfirmation = (value: string) => { secrets.current.confirmation = value; updateConfirmation(value); };
  const focused = useRef(false), submitted = useRef(false);
  const clear = useCallback(() => {
    secrets.current = { password: '', confirmation: '' };
    updatePassword(''); updateConfirmation(''); setVisible(false); setSheet(null);
  }, []);
  useFocusEffect(useCallback(() => {
    focused.current = true; submitted.current = false;
    if (session) void session.inspect();
    return () => { focused.current = false; clear(); };
  }, [session, clear]));
  usePreventRemove(state.busy || visible || sheet !== null || automatic.busy || management.visible || management.state.busy, () => { if (!state.busy && !management.state.busy && !automatic.busy) { clear(); management.dismiss(); } });
  function dismiss() { if (!state.busy && !management.state.busy && !automatic.busy) { clear(); if (management.visible) management.dismiss(); } }
  function submit() {
    if (!focused.current || !navigation.isFocused() || submitted.current || !visible || !session || state.busy || management.state.busy || automatic.busy || state.availability.status !== 'ready') return;
    submitted.current = true;
    const { password: pass, confirmation: confirmed } = secrets.current;
    clear();
    void session.create(pass, confirmed).finally(() => { submitted.current = false; });
  }
  const controlsBusy = state.busy || management.state.busy || automatic.busy;
  const canUseSheet = () => focused.current && navigation.isFocused() && !controlsBusy && !submitted.current && !management.visible;
  const canChoosePreferences = automatic.ready && !controlsBusy;
  const ios = Platform.OS === 'ios';
  const providerOptions: ReadonlyArray<{ value: AutomaticSettings['destination']; label: string }> = ios
    ? [{ value: 'icloud', label: 'iCloud' }, { value: 'google-drive', label: 'Google Drive' }]
    : [{ value: 'google-drive', label: 'Google Drive' }];
  const scheduleOptions = [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }] as const;
  const receipt = state.receipt;
  const inventoryReady = !!state.storage && !state.error && !state.busy;
  const managedFiles = inventoryReady ? state.history.map(file => {
    const finalized = file.status !== 'incomplete' && /^[a-f0-9]{32}\.tkmoneybackup$/.test(file.id);
    const createdAt = finalized ? (receipt && receipt.id + '.tkmoneybackup' === file.id ? receipt.createdAt
      : management.state.verifiedArtifacts?.[file.id.slice(0, 32)]?.createdAt) : undefined;
    const status = !finalized ? 'Incomplete' : createdAt ? 'Previously verified' : 'Not rechecked';
    return { id: file.id, title: createdAt ? new Date(createdAt).toLocaleString() : file.id,
      subtitle: humanBytes(file.bytes) + ' · Local Storage · ' + status, canCopy: finalized && management.canOpen && !controlsBusy };
  }) : [];
  const inventorySummary = inventoryReady ? String(managedFiles.length) + ' local backup files · ' + humanBytes(state.history.reduce((sum, file) => sum + file.bytes, 0)) : state.busy ? 'Checking backup files…' : 'Backup inventory unavailable';
  return {
    managedFiles, inventorySummary,
    openCopy: (filename: string) => {
      if (!canUseSheet() || sheet !== 'manage' || !managedFiles.some(file => file.id === filename && file.canCopy)) return;
      if (management.openCopy(filename)) setSheet('copy');
    },
    returnToManage: () => {
      if (!focused.current || !navigation.isFocused() || controlsBusy || (sheet !== 'copy' && sheet !== 'retention')) return;
      if (management.visible) management.dismiss();
      setSheet('manage');
    },
    sheet, controlsBusy, canChoosePreferences, providerOptions, scheduleOptions,
    lastBackup: receipt ? new Date(receipt.createdAt).toLocaleString() : state.storage && !state.error && state.history.length === 0 ? 'No saved backups' : 'Not verified',
    backupSize: humanBytes(receipt?.bytes),
    manualLocation: 'Local Storage',
    openSheet: (value: Exclude<BackupSheet, null>) => {
      if (canUseSheet() && !visible) setSheet(value);
    },
    chooseLocal: () => {
      // Local Storage is the only supported manual destination. Selecting it never starts a backup.
      if (canUseSheet() && sheet === 'manual-destination') setSheet(null);
    },
    openPassword: () => {
      if (canUseSheet() && !visible && sheet === null && session && state.availability.status === 'ready') setVisible(true);
    },
    chooseSchedule: (value: AutomaticSettings['schedule']) => {
      if (canUseSheet() && canChoosePreferences && sheet === 'frequency') { automatic.schedule(value); setSheet(null); }
    },
    chooseRetention: (value: AutomaticSettings['retention']) => {
      if (canUseSheet() && canChoosePreferences && sheet === 'retention') { automatic.retention(value); setSheet('manage'); }
    },
    openStorageFromSheet: () => { if (canUseSheet()) { setSheet(null); router.push('/(tabs)/more/storage-information'); } },
    openManageBackup: () => router.push('/(tabs)/more/automatic-backup'),
    openStorage: () => router.push('/(tabs)/more/storage-information'),
    state, automatic, management, visible, password, confirmation, reduceMotion: useReduceMotion(),
    canCreate: !!session && !controlsBusy && state.availability.status === 'ready',
    canSubmit: !!session && !controlsBusy && state.availability.status === 'ready' && password.length >= 12 && password === confirmation,
    setPassword, setConfirmation, submit, dismiss,
    inspect: () => { if (focused.current && !management.state.busy && session) void session.inspect(); },
    back: () => { if (controlsBusy) return; if (visible || sheet !== null) dismiss(); else if (management.visible) management.dismiss(); else router.back(); },
  };
}
