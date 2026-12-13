import { Platform } from 'react-native';
import { humanBytes } from '../../shared/format/bytes';
import type { AutomaticSettings } from '../../data/automatic-backup/policy';
import { useAutomaticBackup } from './use-automatic-backup';
import { useDataManagement } from './use-data-management';
import { useCallback, useContext, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove, useRoute, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import type { BackupStatus } from '../../data/backup/session';
import { BackupNavigationContext } from './backup-navigation-context';
import { createSettingsNavigationGate } from './settings-navigation';
import { scheduleAfterSceneLayout } from '../../shared/ui/scene-presentation-policy';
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
  const management = useDataManagement(state.busy);
  const [sheet, setSheet] = useState<BackupSheet>(null);
  const focused = useRef(false);
  const clear = useCallback(() => { setSheet(null); }, []);
  useFocusEffect(useCallback(() => {
    focused.current = true; navigationGate.current.reset();
    return () => { focused.current = false; clear(); };
  }, [session, clear]));
  const managementSession = selected.status === 'selected' ? selected.management : null;
  useFocusEffect(useCallback(() => {
    // The menu only presents navigation and management dialogs; it does not consume backup inventory.
    if (screen !== 'manage' || !session || !openingReady) return;
    // A successfully inspected shared session already contains the observed inventory.
    // Native create still verifies admission and capabilities again before any write.
    return scheduleAfterSceneLayout(requestAnimationFrame, cancelAnimationFrame, () => {
      if (!focused.current || !navigation.isFocused() || managementSession?.getSnapshot().busy) return;
      const current = session.getSnapshot();
      if (!current.busy && current.availability.status !== 'ready') void session.inspect();
    });
  }, [screen, session, managementSession, openingReady, navigation]));
  usePreventRemove(state.busy || sheet !== null || automatic.busy || management.visible || management.state.busy, () => { if (!state.busy && !management.state.busy && !automatic.busy) { if (sheet !== null) dismiss(); else management.dismiss(); } });
  function dismiss() {
    if (state.busy || management.state.busy || automatic.busy) return;
    if (sheet === 'copy' || sheet === 'retention') {
      if (management.visible && !management.dismiss()) return;
      setSheet('manage'); return;
    }
    clear(); if (management.visible) management.dismiss();
  }
  function pressDismiss() {
    if (!focused.current || !navigation.isFocused() || controlsBusy || sheet === null) return;
    tap(); dismiss();
  }
  const realBusy = state.busy || management.state.busy || automatic.busy;
  const controlsBusy = realBusy;
  const canUseSheet = () => focused.current && navigation.isFocused() && !controlsBusy && !management.visible;
  const openDestination = (navigate: () => void) => {
    if (canUseSheet() && sheet === null) navigationGate.current.open(navigate, tap);
  };
  const canChoosePreferences = automatic.ready && !controlsBusy;
  // No cloud connection/remote-verification port exists. None is never a backup destination.
  const canBackUpNow = false;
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
    encryptionOn: false, // No protected enrollment is verified.
    // Local creation receipts never establish a verified cloud backup.
    lastBackup: '—',
    backupSize: '—',
    cloudLocation: 'None',
    openSheet: (value: Exclude<BackupSheet, null>) => {
      if (canUseSheet()) { tap(); setSheet(value); }
    },
    chooseNoCloud: () => {
      // Cloud is not connected. Closing this selector never starts a local backup.
      if (canUseSheet() && sheet === 'cloud-destination') { tap(); setSheet(null); }
    },
    startBackup: () => false, // No connected coordinator exists; the control remains disabled.
    chooseSchedule: (value: AutomaticSettings['schedule']) => {
      if (canUseSheet() && canChoosePreferences && sheet === 'frequency') { tap(); automatic.schedule(value); setSheet(null); }
    },
    chooseRetention: (value: AutomaticSettings['retention']) => {
      if (canUseSheet() && canChoosePreferences && sheet === 'retention') { tap(); automatic.retention(value); setSheet('manage'); }
    },
    openManageBackup: () => openDestination(() => router.push('/(tabs)/more/automatic-backup')),
    openStorage: () => openDestination(() => router.push('/(tabs)/more/storage-information')),
    state, automatic, management, visible: false, reduceMotion: useReduceMotion(),
    canBackUpNow,
    cloudBackupBusy: false,
    backupSummaryIcon: 'cloud' as const,
    backupStatus: 'Connect and verify a supported cloud account before backing up. Encryption and portable recovery setup are also required.',
    dismiss, pressDismiss,
    inspect: () => { if (canUseSheet() && sheet === 'manage' && session && !session.getSnapshot().busy && !managementSession?.getSnapshot().busy) { tap(); void session.inspect(); } },
    back: () => { if (realBusy) return; if (sheet !== null) pressDismiss(); else if (management.visible) management.pressDismiss(); else { tap(); router.back(); } },
  };
}
