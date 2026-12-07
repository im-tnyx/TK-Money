import { createContext, useContext, useSyncExternalStore, type PropsWithChildren } from 'react';
import type { ExpoSqliteLocation } from '../../data/sqlite/expo-driver';
import { createNativeSqliteDatabase } from '../../data/sqlite/native-database';
import { createAccountsRoot } from './accounts-root';

function createNativeAccountsOwner(location: ExpoSqliteLocation | null) {
  return createAccountsRoot(location === null ? null : () => createNativeSqliteDatabase(location));
}

// Activation is deliberately blocked until the storage and recovery policy is approved.
// This module owns one runtime for the JS app lifetime, not one per route or effect.
const owner = createNativeAccountsOwner(null);
const AccountsContext = createContext<typeof owner | null>(null);

export function AccountsProvider({ children }: PropsWithChildren) {
  return <AccountsContext.Provider value={owner}>{children}</AccountsContext.Provider>;
}

export function useAccountsRoot() {
  const root = useContext(AccountsContext);
  if (!root) throw new Error('AccountsProvider is required');
  const snapshot = useSyncExternalStore(root.subscribe, root.getSnapshot, root.getSnapshot);
  return { snapshot, initialize: root.initialize, readCashHistory: root.readCashHistory };
}
