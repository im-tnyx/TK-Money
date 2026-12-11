import { createContext, useContext, useSyncExternalStore, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import type { ExpoSqliteLocation } from '../../data/sqlite/expo-driver';
import { createNativeSqliteDatabase } from '../../data/sqlite/native-database';
import { createIntegratedAccountScreenAdapter } from '../../features/accounts/integrated-account-screen-adapter';
import { createAccountsRoot } from './accounts-root';
import { getNativeV10DevelopmentOwner } from './native-v10-account-candidate';
import type { createSyntheticAccountsOwner, SyntheticAccountsSnapshot } from './synthetic-accounts-owner';

function createNativeAccountsOwner(location: ExpoSqliteLocation | null) {
  return createAccountsRoot(location === null ? null : () => createNativeSqliteDatabase(location));
}

// Production remains blocked. Select only the new-file V10 owner; selection
// is inert and does not initialize storage. A stale V3 runtime may reject the
// canonical admission during Fast Refresh. Fail closed until a full restart.
const owner = createNativeAccountsOwner(null);
type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
export type V10AccountsSelection =
  Readonly<{ status: 'blocked' | 'restart-required'; adapter: null }> |
  Readonly<{ status: 'selected'; adapter: Adapter }>;

function selectV10Development(): V10AccountsSelection {
  if (typeof __DEV__ === 'undefined' || !__DEV__ || (Platform.OS !== 'android' && Platform.OS !== 'ios')) {
    return Object.freeze({ status: 'blocked', adapter: null });
  }
  try {
    return Object.freeze({ status: 'selected', adapter: createIntegratedAccountScreenAdapter(getNativeV10DevelopmentOwner()) });
  } catch {
    return Object.freeze({ status: 'restart-required', adapter: null });
  }
}

const selection = selectV10Development();
const AccountsContext = createContext<V10AccountsSelection | null>(null);

export function AccountsProvider({ children }: PropsWithChildren) {
  return <AccountsContext.Provider value={selection}>{children}</AccountsContext.Provider>;
}

export function useV10AccountsSelection(): V10AccountsSelection {
  const context = useContext(AccountsContext);
  if (!context) throw new Error('AccountsProvider is required');
  return context;
}

// Temporary typed compatibility for unmounted V3 controllers and the shared
// Add hook. No legacy owner, subscription, sample fallback or enable action
// is admitted through the provider. Remove the compatibility surface after
// the registered V10 entry routes are connected.
type LegacySyntheticSelection = Readonly<{
  root: ReturnType<typeof createSyntheticAccountsOwner> | null;
  snapshot: SyntheticAccountsSnapshot | null;
  synthetic: boolean;
  enableSynthetic: (() => void) | undefined;
}>;
const blockedLegacy: LegacySyntheticSelection = Object.freeze({
  root: null, snapshot: null, synthetic: false, enableSynthetic: undefined,
});
export function useSyntheticAccountsRoot(): LegacySyntheticSelection {
  useV10AccountsSelection();
  return blockedLegacy;
}

/** Retained blocked V2 hook contract; no production storage location. */
export function useAccountsRoot() {
  const context = useContext(AccountsContext);
  if (!context) throw new Error('AccountsProvider is required');
  const root = owner;
  const snapshot = useSyncExternalStore(root.subscribe, root.getSnapshot, root.getSnapshot);
  const recoveryBlocked = useSyncExternalStore(root.subscribeRecovery, root.getRecoveryBlocked, root.getRecoveryBlocked);
  return { snapshot, recoveryBlocked, getRootSnapshot: root.getSnapshot, initialize: root.initialize, readCashHistory: root.readCashHistory,
    recoverCash: root.recoverCash, synthetic: false, enableSynthetic: undefined };
}
