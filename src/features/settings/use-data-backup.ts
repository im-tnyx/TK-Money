import { useAutomaticBackup } from './use-automatic-backup';
import { useDataManagement } from './use-data-management';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import type { BackupStatus } from '../../data/backup/session';
const unavailable: BackupStatus = Object.freeze({ availability: { status: 'unavailable' as const, message: 'Account storage unavailable. Resolve Account recovery or fully restart, then retry.' }, busy: false, phase: 'Account storage is unavailable. Fully restart or resolve Account recovery.',
  error: null, receipt: null, history: [], storage: null });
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
  const secrets = useRef({ password: '', confirmation: '' });
  const setPassword = (value: string) => { secrets.current.password = value; updatePassword(value); };
  const setConfirmation = (value: string) => { secrets.current.confirmation = value; updateConfirmation(value); };
  const focused = useRef(false), submitted = useRef(false);
  const clear = useCallback(() => {
    secrets.current = { password: '', confirmation: '' };
    updatePassword(''); updateConfirmation(''); setVisible(false);
  }, []);
  useFocusEffect(useCallback(() => {
    focused.current = true; submitted.current = false;
    if (session) void session.inspect();
    return () => { focused.current = false; clear(); };
  }, [session, clear]));
  usePreventRemove(state.busy || visible || management.visible || management.state.busy, () => { if (!state.busy && !management.state.busy) { clear(); management.dismiss(); } });
  function dismiss() { if (!state.busy) clear(); }
  function submit() {
    if (!focused.current || !navigation.isFocused() || submitted.current || !session || state.busy || management.state.busy || state.availability.status !== 'ready') return;
    submitted.current = true;
    const { password: pass, confirmation: confirmed } = secrets.current;
    clear();
    void session.create(pass, confirmed).finally(() => { submitted.current = false; });
  }
  return {
    openHistory: () => router.push('/(tabs)/more/backup-history'),
    openAutomatic: () => router.push('/(tabs)/more/automatic-backup'),
    openStorage: () => router.push('/(tabs)/more/storage-information'),
    state, automatic, management, visible, password, confirmation, reduceMotion: useReduceMotion(),
    canCreate: !!session && !management.state.busy && !state.busy && state.availability.status === 'ready',
    canSubmit: !!session && !management.state.busy && !state.busy && state.availability.status === 'ready' && password.length >= 12 && password === confirmation,
    setPassword, setConfirmation, submit, dismiss,
    open: () => { if (focused.current && !management.state.busy && !state.busy && session && state.availability.status === 'ready') setVisible(true); },
    inspect: () => { if (focused.current && !management.state.busy && session) void session.inspect(); },
    back: () => { if (state.busy || management.state.busy) return; if (visible) clear(); else if (management.visible) management.dismiss(); else router.back(); },
  };
}
