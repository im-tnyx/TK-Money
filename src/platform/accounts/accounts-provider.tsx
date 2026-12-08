import { createContext, useContext, useState, useSyncExternalStore, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import type { ExpoSqliteLocation } from '../../data/sqlite/expo-driver';
import { createNativeSqliteDatabase, openSyntheticAccountsConnection } from '../../data/sqlite/native-database';
import { createAccountsRoot } from './accounts-root';
import { createSyntheticAccountsOwner } from './synthetic-accounts-owner';

function createNativeAccountsOwner(location: ExpoSqliteLocation | null) {
  return createAccountsRoot(location === null ? null : () => createNativeSqliteDatabase(location));
}

// Production stays blocked. Only the explicitly selected development owner
// may open the existing reserved synthetic file. No legacy editor owns it.
const owner = createNativeAccountsOwner(null);
const syntheticOwner = __DEV__ && (Platform.OS === 'android' || Platform.OS === 'ios')
  ? createSyntheticAccountsOwner(openSyntheticAccountsConnection) : null;
let selectedOwner: typeof syntheticOwner = null;
type AccountsContextValue = Readonly<{ synthetic: typeof syntheticOwner; enableSynthetic?: () => void }>;
const AccountsContext = createContext<AccountsContextValue | null>(null);
const noSubscribe = () => () => {};
const noSnapshot = () => null;

export function AccountsProvider({ children }: PropsWithChildren) {
  const [root, setRoot] = useState<typeof syntheticOwner>(() => selectedOwner);
  const enableSynthetic = !root && syntheticOwner ? () => {
    selectedOwner = syntheticOwner;
    setRoot(syntheticOwner);
  } : undefined;
  return <AccountsContext.Provider value={{ synthetic: root, enableSynthetic }}>{children}</AccountsContext.Provider>;
}

export function useSyntheticAccountsRoot() {
  const context = useContext(AccountsContext);
  if (!context) throw new Error('AccountsProvider is required');
  const root = context.synthetic;
  const snapshot = useSyncExternalStore(root?.subscribe ?? noSubscribe, root?.getSnapshot ?? noSnapshot, noSnapshot);
  return { root, snapshot, synthetic: root !== null, enableSynthetic: context.enableSynthetic };
}

/** Retained blocked legacy contract for the unmounted V2 editor hook.
 * V2 recovery is exclusively owned by createSyntheticAccountsOwner. */
export function useAccountsRoot() {
  const context = useContext(AccountsContext);
  if (!context) throw new Error('AccountsProvider is required');
  const root = owner;
  const snapshot = useSyncExternalStore(root.subscribe, root.getSnapshot, root.getSnapshot);
  const recoveryBlocked = useSyncExternalStore(root.subscribeRecovery, root.getRecoveryBlocked, root.getRecoveryBlocked);
  return { snapshot, recoveryBlocked, getRootSnapshot: root.getSnapshot, initialize: root.initialize, readCashHistory: root.readCashHistory,
    recoverCash: root.recoverCash, synthetic: false, enableSynthetic: undefined };
}
