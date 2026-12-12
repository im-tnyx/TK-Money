import { createContext, useContext, useEffect, useSyncExternalStore, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { createIntegratedAccountScreenAdapter } from '../../features/accounts/integrated-account-screen-adapter';
import { getAccountStorageStartup } from './account-storage-startup';
import { getNativeV10DevelopmentOwner } from './native-v10-account-candidate';

// Production remains blocked. Select only the new-file V10 owner; selection
// is inert and does not initialize storage. A stale V3 runtime may reject the
// canonical admission during Fast Refresh. Fail closed until a full restart.
type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
export type V10AccountsSelection =
  Readonly<{ status: 'blocked' | 'restart-required'; adapter: null }> |
  Readonly<{ status: 'selected'; adapter: Adapter; startup: ReturnType<typeof getAccountStorageStartup> }>;

function selectV10Development(): V10AccountsSelection {
  if (typeof __DEV__ === 'undefined' || !__DEV__ || (Platform.OS !== 'android' && Platform.OS !== 'ios')) {
    return Object.freeze({ status: 'blocked', adapter: null });
  }
  try {
    const owner = getNativeV10DevelopmentOwner();
    return Object.freeze({ status: 'selected', adapter: createIntegratedAccountScreenAdapter(owner, { automaticStartup: true }),
      startup: getAccountStorageStartup(owner) });
  } catch {
    return Object.freeze({ status: 'restart-required', adapter: null });
  }
}

const selection = selectV10Development();
const AccountsContext = createContext<V10AccountsSelection | null>(null);

export function AccountsProvider({ children }: PropsWithChildren) {
  useEffect(() => {
    if (selection.status === 'selected') void selection.startup.start();
    // Cleanup never closes process-owned storage or cancels in-flight SQLite.
  }, []);
  return <AccountsContext.Provider value={selection}>{children}</AccountsContext.Provider>;
}

export function useV10AccountsSelection(): V10AccountsSelection {
  const context = useContext(AccountsContext);
  if (!context) throw new Error('AccountsProvider is required');
  return context;
}

const noSubscription = () => () => {};
const settled = () => 'settled' as const;
export function useAccountStorageStartupState() {
  const selected = useV10AccountsSelection();
  const startup = selected.status === 'selected' ? selected.startup : null;
  return useSyncExternalStore(startup?.subscribe ?? noSubscription, startup?.getSnapshot ?? settled, startup?.getSnapshot ?? settled);
}

export function useAccountStorageStartupReady(): boolean {
  const state = useAccountStorageStartupState();
  return state === 'settled' || state === 'timed-out';
}
