import { getNativeDataManagement } from '../backup/native-data-management';
import { getLocalBackupSession } from '../backup/native-local-backup';
import { createContext, useContext, useEffect, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { createIntegratedAccountScreenAdapter } from '../../features/accounts/integrated-account-screen-adapter';
import { getAccountStorageStartup } from './account-storage-startup';
import { getNativeV10DevelopmentOwner } from './native-v10-account-candidate';
import { resolveV10RuntimeAdmission } from './v10-runtime-admission';

// Production remains blocked. Select only the new-file V10 owner; selection
// is inert and does not initialize storage. An incompatible retained owner
// rejects admission during Fast Refresh. Fail closed until a full restart.
type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
export type V10AccountsSelection =
  Readonly<{ status: 'blocked' | 'restart-required'; adapter: null }> |
  Readonly<{ status: 'selected'; management: ReturnType<typeof getNativeDataManagement>; backup: ReturnType<typeof getLocalBackupSession>; adapter: Adapter; startup: ReturnType<typeof getAccountStorageStartup>; getReminders: ReturnType<typeof getNativeV10DevelopmentOwner>['getReminders']; reconcileReminders: () => Promise<void> }>;

function selectV10Development(): V10AccountsSelection {
  const config = Constants.expoConfig;
  const admission = resolveV10RuntimeAdmission({
    platform: Platform.OS, dev: typeof __DEV__ === 'boolean' ? __DEV__ : undefined,
    executionEnvironment: Constants.executionEnvironment, appOwnership: Constants.appOwnership,
    expoVersion: Constants.expoVersion, manifestRuntimeVersion: Constants.manifest2?.runtimeVersion,
    owner: config?.owner, slug: config?.slug, projectId: config?.extra?.eas?.projectId,
    previewMarker: config?.extra?.syntheticV10Preview, scopeKey: Constants.manifest2?.extra?.scopeKey,
  });
  if (!admission) {
    return Object.freeze({ status: 'blocked', adapter: null });
  }
  try {
    const owner = getNativeV10DevelopmentOwner(admission);
    return Object.freeze({ status: 'selected', management: getNativeDataManagement(owner, admission), backup: getLocalBackupSession(owner, admission), adapter: createIntegratedAccountScreenAdapter(owner, { automaticStartup: true }),
      startup: getAccountStorageStartup(owner), getReminders: owner.getReminders, reconcileReminders: owner.reconcileReminders });
  } catch {
    return Object.freeze({ status: 'restart-required', adapter: null });
  }
}

const selection = selectV10Development();
const AccountsContext = createContext<V10AccountsSelection | null>(null);

export function AccountsProvider({ children }: PropsWithChildren) {
  useEffect(() => {
    if (selection.status !== 'selected') return;
    const selected = selection;
    const reconcile = () => { void selected.reconcileReminders().catch(() => {}); };
    const unsubscribe = selected.startup.subscribe(() => {
      if (selected.startup.getSnapshot() === 'settled') reconcile();
    });
    if (selected.startup.getSnapshot() === 'settled') reconcile();
    void selected.startup.start();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void selected.reconcileReminders().catch(() => {});
    });
    return () => { listener.remove(); unsubscribe(); };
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
