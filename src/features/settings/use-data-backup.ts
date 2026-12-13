import { Platform } from 'react-native';
import { requireBackupPassword } from '../../data/backup/container';
import { humanBytes } from '../../shared/format/bytes';
import type { AutomaticSettings } from '../../data/automatic-backup/policy';
import { useAutomaticBackup } from './use-automatic-backup';
import { useDataManagement } from './use-data-management';
import { useCallback, useContext, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove, useRoute, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import type { BackupStatus } from '../../data/backup/session';
import { BackupNavigationContext } from './backup-navigation-context';
import { createSettingsNavigationGate } from './settings-navigation';
import { scheduleAfterSceneLayout } from '../../shared/ui/scene-presentation-policy';
import { initialPasswordVisibility, reducePasswordVisibility, type BackupPasswordField } from './backup-password-visibility';
const unavailable: BackupStatus = Object.freeze({ availability: { status: 'unavailable' as const, message: 'Account storage unavailable. Resolve Account recovery or fully restart, then retry.' }, busy: false, phase: 'Account storage is unavailable. Fully restart or resolve Account recovery.',
  error: null, receipt: null, history: [], storage: null });
type BackupSheet = 'cloud-destination' | 'frequency' | 'retention' | 'manage' | 'copy' | 'security' | null;
const idle = () => unavailable;
const noSubscribe = () => () => {};
export function useDataBackup(screen: 'menu' | 'manage') {
  const router = useRouter(), navigation = useNavigation(), route = useRoute();
  const { reduceMotion: stackReduceMotion, completedKeys } = useContext(BackupNavigationContext);
  const openingReady = stackReduceMotion || completedKeys.has(route.key) || navigation.getState()?.routes[0]?.key === route.key;
  const navigationGate = useRef(createSettingsNavigationGate());
  const selected = useV10AccountsSelection();
  const session = selected.status === 'selected' ? selected.backup : null;
  const state = useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? idle, session?.getSnapshot ?? idle);
  const automatic = useAutomaticBackup();
  const { tap } = useHapticFeedback();
  const [backupPreviewStage, setBackupPreviewStage] = useState<'idle' | 'preparing' | 'complete'>('idle');
  const backupPreviewRunning = backupPreviewStage === 'preparing';
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const management = useDataManagement(state.busy || backupPreviewRunning);
  const [visible, setVisible] = useState(false), [password, updatePassword] = useState(''), [confirmation, updateConfirmation] = useState('');
  // The account provider only admits development and synthetic Expo Go preview runtimes.
  // This demonstration never enables a real cryptographic capability.
  const encryptionPreview = selected.status === 'selected';
  const [previewEncryptionOn, setPreviewEncryptionOn] = useState(false);
  const [encryptionSuccess, setEncryptionSuccess] = useState(false);
  const [passwordVisibility, dispatchPasswordVisibility] = useReducer(reducePasswordVisibility, initialPasswordVisibility);
  const [sheet, setSheet] = useState<BackupSheet>(null);
  const secrets = useRef({ password: '', confirmation: '' });
  const setPassword = (value: string) => { secrets.current.password = value; updatePassword(value); };
  const setConfirmation = (value: string) => { secrets.current.confirmation = value; updateConfirmation(value); };
  const focused = useRef(false);
  const cancelBackupPreview = useCallback(() => {
    if (previewTimer.current !== null) clearTimeout(previewTimer.current);
    previewTimer.current = null;
    setBackupPreviewStage('idle');
  }, []);
  const clear = useCallback(() => {
    secrets.current = { password: '', confirmation: '' };
    updatePassword(''); updateConfirmation(''); dispatchPasswordVisibility({ type: 'reset' }); setVisible(false); setEncryptionSuccess(false); setSheet(null);
  }, []);
  useFocusEffect(useCallback(() => {
    focused.current = true; navigationGate.current.reset();
    return () => { focused.current = false; cancelBackupPreview(); clear(); };
  }, [session, clear, cancelBackupPreview]));
  const managementSession = selected.status === 'selected' ? selected.management : null;
  useFocusEffect(useCallback(() => {
    // The menu only presents navigation and management dialogs; it does not consume backup inventory.
    if (screen !== 'manage' || !session || !openingReady) return;
    // A successfully inspected shared session already contains the observed inventory.
    // Native create still verifies admission and capabilities again before any write.
    return scheduleAfterSceneLayout(requestAnimationFrame, cancelAnimationFrame, () => {
      if (!focused.current || !navigation.isFocused() || previewTimer.current !== null || managementSession?.getSnapshot().busy) return;
      const current = session.getSnapshot();
      if (!current.busy && current.availability.status !== 'ready') void session.inspect();
    });
  }, [screen, session, managementSession, openingReady, navigation]));
  usePreventRemove(state.busy || visible || sheet !== null || automatic.busy || management.visible || management.state.busy, () => { if (!state.busy && !management.state.busy && !automatic.busy) { if (visible || sheet !== null) dismiss(); else management.dismiss(); } });
  function dismiss() {
    if (state.busy || management.state.busy || automatic.busy) return;
    if (sheet === 'copy' || sheet === 'retention') {
      if (management.visible && !management.dismiss()) return;
      setSheet('manage'); return;
    }
    const returnToSecurity = visible && sheet === 'security';
    clear(); if (management.visible) management.dismiss();
    if (returnToSecurity) setSheet('security');
  }
  function pressDismiss() {
    if (!focused.current || !navigation.isFocused() || controlsBusy || (!visible && sheet === null)) return;
    tap(); dismiss();
  }
  const realBusy = state.busy || management.state.busy || automatic.busy;
  const controlsBusy = realBusy || backupPreviewRunning;
  const canUseSheet = () => focused.current && navigation.isFocused() && !controlsBusy && previewTimer.current === null && !management.visible;
  const openDestination = (navigate: () => void) => {
    if (canUseSheet() && !visible && sheet === null) navigationGate.current.open(navigate, tap);
  };
  const canChoosePreferences = automatic.ready && !controlsBusy;
  const isEncryptionSetup = visible && sheet === 'security';
  const canPreviewBackup = encryptionPreview && !!session && !controlsBusy && state.availability.status === 'ready';
  let validPassword = false;
  try { requireBackupPassword(password); validPassword = true; } catch { /* draft is not valid yet */ }
  const passwordHint = password.length === 0 ? 'Use 12–256 characters.' : !validPassword ? 'Use a valid password of 12–256 characters.' : confirmation.length === 0 ? 'Confirm your password.' : password !== confirmation ? 'Passwords do not match.' : 'Passwords match.';
  const ios = Platform.OS === 'ios';
  const providerOptions: ReadonlyArray<{ value: AutomaticSettings['destination']; label: string }> = ios
    ? [{ value: 'icloud', label: 'iCloud' }, { value: 'google-drive', label: 'Google Drive' }]
    : [{ value: 'google-drive', label: 'Google Drive' }];
  const scheduleOptions = [{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }] as const;
  const receipt = state.receipt;
  const inventoryReady = !!state.storage && !state.error;
  const managedFiles = inventoryReady ? state.history.map(file => {
    const finalized = file.status !== 'incomplete' && /^[a-f0-9]{32}\.tkmoneybackup$/.test(file.id);
    const createdAt = finalized ? (receipt && receipt.id + '.tkmoneybackup' === file.id ? receipt.createdAt
      : management.state.verifiedArtifacts?.[file.id.slice(0, 32)]?.createdAt) : undefined;
    const status = !finalized ? 'Incomplete' : createdAt ? 'Previously verified' : 'Not rechecked';
    return { id: file.id, title: createdAt ? new Date(createdAt).toLocaleString() : file.id,
      subtitle: humanBytes(file.bytes) + ' · Local Storage · ' + status, canCopy: finalized && management.canOpen && !controlsBusy };
  }) : [];
  const inventorySummary = inventoryReady ? String(managedFiles.length) + ' local backup files · ' + humanBytes(state.history.reduce((sum, file) => sum + file.bytes, 0)) + (state.busy ? ' · Refreshing' : '') : state.busy ? 'Checking backup files…' : 'Backup inventory unavailable';
  return {
    managedFiles, inventorySummary,
    openCopy: (filename: string) => {
      if (!canUseSheet() || sheet !== 'manage' || !managedFiles.some(file => file.id === filename && file.canCopy)) return;
      if (management.openCopy(filename)) setSheet('copy');
    },
    sheet, controlsBusy, canChoosePreferences, providerOptions, scheduleOptions,
    activePasswordField: visible && !controlsBusy ? passwordVisibility.active : null,
    showPassword: visible && !controlsBusy && passwordVisibility.active === 'password' && passwordVisibility.revealed,
    showConfirmation: visible && !controlsBusy && passwordVisibility.active === 'confirmation' && passwordVisibility.revealed,
    passwordHint, isEncryptionSetup, encryptionSuccess,
    encryptionPreview, previewEncryptionOn: encryptionPreview && previewEncryptionOn,
    canStartEncryption: encryptionPreview && !controlsBusy,
    canConfirmEncryption: encryptionPreview && !controlsBusy && isEncryptionSetup && validPassword && password === confirmation,
    lastBackup: receipt ? new Date(receipt.createdAt).toLocaleString() : inventoryReady && !state.busy && state.availability.status === 'ready' && state.history.length === 0 ? 'Never' : '—',
    backupSize: receipt && Number.isSafeInteger(receipt.bytes) && receipt.bytes >= 0 ? humanBytes(receipt.bytes) : '—',
    cloudLocation: 'None',
    openSheet: (value: Exclude<BackupSheet, null>) => {
      if (canUseSheet() && !visible) { tap(); setSheet(value); }
    },
    chooseNoCloud: () => {
      // Cloud is not connected. Closing this selector never starts a local backup.
      if (canUseSheet() && sheet === 'cloud-destination') { tap(); setSheet(null); }
    },
    startBackupPreview: () => {
      // Presentation only until direct backup has an approved key/credential policy.
      if (!encryptionPreview || !canUseSheet() || visible || sheet !== null || !session) return;
      const current = session.getSnapshot();
      if (current.busy || current.availability.status !== 'ready' || managementSession?.getSnapshot().busy) return;
      tap(); setBackupPreviewStage('preparing');
      // Deliberate short UI-test animation, not a native backup or a completion receipt.
      previewTimer.current = setTimeout(() => {
        previewTimer.current = null;
        if (focused.current && navigation.isFocused()) setBackupPreviewStage('complete');
      }, 1500);
    },
    startSecurityPassword: () => {
      if (encryptionPreview && canUseSheet() && !visible && sheet === 'security' && !previewEncryptionOn) { tap(); setVisible(true); }
    },
    confirmEncryptionPreview: () => {
      if (!encryptionPreview || !canUseSheet() || !isEncryptionSetup || previewEncryptionOn) return;
      const { password: draft, confirmation: confirmed } = secrets.current;
      try { requireBackupPassword(draft); } catch { return; }
      if (draft !== confirmed) return;
      tap();
      // Keep the same modal open; discard the draft before showing success.
      secrets.current = { password: '', confirmation: '' };
      updatePassword(''); updateConfirmation(''); dispatchPasswordVisibility({ type: 'reset' }); setVisible(false);
      setPreviewEncryptionOn(true); setEncryptionSuccess(true);
    },
    turnOffEncryptionPreview: () => {
      if (!encryptionPreview || !canUseSheet() || visible || encryptionSuccess || !previewEncryptionOn || sheet !== 'security') return;
      tap(); clear();
      setPreviewEncryptionOn(false);
    },
    focusPasswordField: (field: BackupPasswordField) => {
      if (canUseSheet() && visible) dispatchPasswordVisibility({ type: 'focus', field });
    },
    blurPasswordField: (field: BackupPasswordField) => {
      dispatchPasswordVisibility({ type: 'blur', field });
    },
    togglePasswordVisibility: () => {
      if (canUseSheet() && visible && passwordVisibility.active === 'password') { tap(); dispatchPasswordVisibility({ type: 'toggle', field: 'password' }); }
    },
    toggleConfirmationVisibility: () => {
      if (canUseSheet() && visible && passwordVisibility.active === 'confirmation') { tap(); dispatchPasswordVisibility({ type: 'toggle', field: 'confirmation' }); }
    },
    chooseSchedule: (value: AutomaticSettings['schedule']) => {
      if (canUseSheet() && canChoosePreferences && sheet === 'frequency') { tap(); automatic.schedule(value); setSheet(null); }
    },
    chooseRetention: (value: AutomaticSettings['retention']) => {
      if (canUseSheet() && canChoosePreferences && sheet === 'retention') { tap(); automatic.retention(value); setSheet('manage'); }
    },
    openManageBackup: () => openDestination(() => router.push('/(tabs)/more/automatic-backup')),
    openStorage: () => openDestination(() => router.push('/(tabs)/more/storage-information')),
    state, automatic, management, visible, password, confirmation, reduceMotion: useReduceMotion(),
    canPreviewBackup, backupPreviewRunning,
    backupSummaryIcon: backupPreviewRunning ? 'cloud' as const
      : encryptionPreview && previewEncryptionOn ? 'cloud_lock' as const
      : backupPreviewStage === 'complete' ? 'cloud_done' as const : 'cloud' as const,
    backupPreviewStatus: backupPreviewRunning ? 'Preparing... (UI preview)' : backupPreviewStage === 'complete' ? 'Preview complete. No backup created.' : 'UI preview only. No backup is created.',
    setPassword, setConfirmation, dismiss, pressDismiss,
    inspect: () => { if (canUseSheet() && sheet === 'manage' && session && !session.getSnapshot().busy && !managementSession?.getSnapshot().busy) { tap(); void session.inspect(); } },
    back: () => { if (realBusy) return; if (visible || sheet !== null) pressDismiss(); else if (management.visible) management.pressDismiss(); else { tap(); router.back(); } },
  };
}
