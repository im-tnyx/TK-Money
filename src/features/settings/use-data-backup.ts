import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import type { BackupStatus } from '../../data/backup/session';
const unavailable: BackupStatus = Object.freeze({ busy: false, phase: 'Account storage is unavailable. Fully restart or resolve Account recovery.',
  error: null, receipt: null, history: [], storage: null });
const idle = () => unavailable;
const noSubscribe = () => () => {};
export function useDataBackup() {
  const router = useRouter(), navigation = useNavigation();
  const selected = useV10AccountsSelection();
  const session = selected.status === 'selected' ? selected.backup : null;
  const state = useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? idle, session?.getSnapshot ?? idle);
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
  usePreventRemove(state.busy || visible, () => { if (!state.busy) clear(); });
  function dismiss() { if (!state.busy) clear(); }
  function submit() {
    if (!focused.current || !navigation.isFocused() || submitted.current || !session || state.busy) return;
    submitted.current = true;
    const { password: pass, confirmation: confirmed } = secrets.current;
    clear();
    void session.create(pass, confirmed).finally(() => { submitted.current = false; });
  }
  return {
    state, visible, password, confirmation, reduceMotion: useReduceMotion(),
    canCreate: !!session && !state.busy,
    canSubmit: !!session && !state.busy && password.length >= 12 && password === confirmation,
    setPassword, setConfirmation, submit, dismiss,
    open: () => { if (focused.current && !state.busy && session) setVisible(true); },
    inspect: () => { if (focused.current && session) void session.inspect(); },
    back: () => { if (state.busy) return; if (visible) clear(); else router.back(); },
  };
}
