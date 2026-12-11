import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { bindIntegratedAddAccount } from './integrated-add-account-binding';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';
import { useAddAccount } from './use-add-account';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;

/** An isolated destination consumes the in-memory Add entry once per mount.
 * A changed ticket/adapter cannot swap the editor or select a legacy owner. */
export function useIntegratedAddAccount(adapter: Adapter, entry: IntegratedAccountEntry,
    onExit: (entry: IntegratedAccountEntry, toAccount: boolean) => void, isSceneCurrent: () => boolean = () => true) {
  const [initial] = useState(() => ({ adapter, entry, binding: bindIntegratedAddAccount(adapter, entry, isSceneCurrent) }));
  useSyncExternalStore(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot);
  const navigation = useNavigation();
  const live = useRef({ adapter, entry, onExit });
  useLayoutEffect(() => { live.current = { adapter, entry, onExit }; }, [adapter, entry, onExit]);
  const focusRef = useRef<object | null>(null);
  const [focus, setFocus] = useState<object | null>(null);
  useFocusEffect(useCallback(() => {
    const token = {};
    focusRef.current = token;
    setFocus(token);
    return () => { focusRef.current = null; };
  }, []));
  return useAddAccount(initial.binding?.runtime ?? null, {
    binding: initial.binding,
    isSceneCurrent,
    isCurrent: () => adapter === initial.adapter && entry === initial.entry &&
      live.current.adapter === initial.adapter && live.current.entry === initial.entry &&
      focus !== null && focusRef.current === focus && navigation.isFocused() &&
      isSceneCurrent() && initial.binding?.isCurrent() === true,
    onExit: toAccount => { if (isSceneCurrent()) live.current.onExit(initial.entry, toAccount); },
  });
}
