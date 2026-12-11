import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import type { IntegratedAccountEntry } from './integrated-account-screen-adapter';
import { getNativeV10AccountNavigation, openNativeV10AccountEntry, exitNativeV10AccountEntry,
  type NativeV10EntryKind, type NativeV10EntryLease } from './native-v10-account-navigation';
import { AccountEntryUnavailable } from './account-entry-unavailable';
import { IsolatedV10IntegratedAddAccountScreen } from './isolated-v10-integrated-add-account-screen';
import { IsolatedV10IntegratedAccountDetailScreen } from './isolated-v10-integrated-account-detail-screen';
import { IsolatedV10IntegratedManageAccountsScreen } from './isolated-v10-integrated-manage-accounts-screen';

/** Pin the adapter and opaque token once per real native route mount.
 * Claim on focus, never in render. Native blur alone does not retire a
 * Manage host underneath Add. Unmount or a changed route permanently
 * invalidates its callbacks; no legacy controller or sample fallback. */
export function NativeV10AccountEntryRoute({ kind }: { kind: NativeV10EntryKind }) {
  const selection = useV10AccountsSelection();
  const adapter = selection.adapter;
  const { accountEntry } = useLocalSearchParams();
  const token = typeof accountEntry === 'string' ? accountEntry : null;
  const navigation = useNavigation(), router = useRouter();
  const [initial] = useState(() => ({ adapter, token, kind }));
  const same = adapter === initial.adapter && token === initial.token && kind === initial.kind;
  const mounted = useRef(false);
  const retired = useRef(false);
  const retained = useRef<NativeV10EntryLease | null>(null);
  const [lease, setLease] = useState<NativeV10EntryLease | null>(null);

  useLayoutEffect(() => {
    if (!same) { retired.current = true; retained.current?.suspend(); return; }
    mounted.current = true;
    if (!retired.current && retained.current && !retained.current.resume()) retired.current = true;
    return () => { mounted.current = false; retained.current?.suspend(); };
  }, [same]);

  useFocusEffect(useCallback(() => {
    if (!same || retired.current || !mounted.current || retained.current || !initial.adapter || !initial.token) return;
    const next = getNativeV10AccountNavigation(initial.adapter).claim(initial.token, initial.kind,
      () => mounted.current && !retired.current && navigation.isFocused());
    if (next) { retained.current = next; setLease(next); }
  }, [initial, same, navigation]));

  const isSceneCurrent = () => same && mounted.current && !retired.current && lease !== null &&
    retained.current === lease && lease.isCurrent();
  const focused = () => isSceneCurrent() && navigation.isFocused();
  if (!adapter || !lease || !isSceneCurrent()) return <AccountEntryUnavailable kind={kind} />;

  const entry = lease.entry;
  function onExit(expected: IntegratedAccountEntry, toAccount = false) {
    if (expected !== entry || !focused() || entry.snapshot.runtime.getSnapshot().busy) return;
    exitNativeV10AccountEntry(kind, toAccount, router);
  }
  function onEntry(next: IntegratedAccountEntry) {
    if (kind !== 'manage' || next.target.kind !== 'add' || !focused() || !initial.adapter) return;
    openNativeV10AccountEntry(initial.adapter, next, focused, router);
  }
  switch (kind) {
    case 'add':
      return <IsolatedV10IntegratedAddAccountScreen adapter={adapter} entry={entry} onExit={onExit} isSceneCurrent={isSceneCurrent} />;
    case 'detail':
      return <IsolatedV10IntegratedAccountDetailScreen adapter={adapter} entry={entry} onExit={onExit} isSceneCurrent={isSceneCurrent} />;
    case 'manage':
      return <IsolatedV10IntegratedManageAccountsScreen adapter={adapter} entry={entry}
        onEntry={onEntry} onExit={onExit} isSceneCurrent={isSceneCurrent} />;
  }
}
