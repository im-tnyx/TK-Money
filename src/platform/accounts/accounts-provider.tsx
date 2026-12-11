import { createContext, useContext, type PropsWithChildren } from 'react';
import { Platform } from 'react-native';
import { createIntegratedAccountScreenAdapter } from '../../features/accounts/integrated-account-screen-adapter';
import { getNativeV10DevelopmentOwner } from './native-v10-account-candidate';

// Production remains blocked. Select only the new-file V10 owner; selection
// is inert and does not initialize storage. A stale V3 runtime may reject the
// canonical admission during Fast Refresh. Fail closed until a full restart.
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
