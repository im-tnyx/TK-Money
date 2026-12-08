import { createContext, useContext, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import type { ExpoSqliteLocation } from '../../data/sqlite/expo-driver';
import { createNativeSqliteDatabase, createSyntheticCashDatabase } from '../../data/sqlite/native-database';
import { createAccountsRoot } from './accounts-root';

function createNativeAccountsOwner(location: ExpoSqliteLocation | null) {
  return createAccountsRoot(location === null ? null : () => createNativeSqliteDatabase(location));
}

// Production remains blocked. A second lazy owner is reserved for explicit synthetic testing.
const owner = createNativeAccountsOwner(null);
const syntheticOwner = __DEV__ && (Platform.OS === 'android' || Platform.OS === 'ios')
  ? createAccountsRoot(createSyntheticCashDatabase, 'journal') : null;
let selectedOwner = owner;
type AccountsContextValue = Readonly<{ root: typeof owner; enableSynthetic?: () => void }>;
const AccountsContext = createContext<AccountsContextValue | null>(null);

export function AccountsProvider({ children }: PropsWithChildren) {
  const [root, setRoot] = useState(() => selectedOwner);
  const enableSynthetic = root === owner && syntheticOwner ? () => {
    if (!syntheticOwner) return;
    selectedOwner = syntheticOwner;
    setRoot(syntheticOwner);
  } : undefined;
  return <AccountsContext.Provider value={{ root, enableSynthetic }}>{children}</AccountsContext.Provider>;
}

export function useAccountsRoot() {
  const context = useContext(AccountsContext);
  if (!context) throw new Error('AccountsProvider is required');
  const { root, enableSynthetic } = context;
  const snapshot = useSyncExternalStore(root.subscribe, root.getSnapshot, root.getSnapshot);
  const recoveryBlocked = useSyncExternalStore(root.subscribeRecovery, root.getRecoveryBlocked, root.getRecoveryBlocked);
  return { snapshot, recoveryBlocked, getRootSnapshot: root.getSnapshot, initialize: root.initialize, readCashHistory: root.readCashHistory,
    recoverCash: root.recoverCash, synthetic: root === syntheticOwner, enableSynthetic };
}
