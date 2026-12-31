import { getNativeDataManagement } from '../backup/native-data-management';
import { getLocalBackupSession } from '../backup/native-local-backup';
import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { createIntegratedAccountScreenAdapter } from '../../features/accounts/integrated-account-screen-adapter';
import { getAccountStorageStartup } from './account-storage-startup';
import { getNativeV10DevelopmentOwner } from './native-v10-account-candidate';
import { resolveV10RuntimeAdmission } from './v10-runtime-admission';
import { preferenceAdmission } from '../../data/preferences/preference-admission';
import { reloadAccountGroupsAfterMaintenance } from '../../features/accounts/use-account-groups';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { useHapticFeedback } from '../haptic-feedback';

// Production remains blocked. Select only the new-file V10 owner; selection
// is inert and does not initialize storage. An incompatible retained owner
// rejects admission during Fast Refresh. Fail closed until a full restart.
type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
export type V10AccountsSelection =
  Readonly<{ status: 'blocked' | 'restart-required'; adapter: null }> |
  Readonly<{ status: 'selected'; reset: ReturnType<typeof getNativeV10DevelopmentOwner>['reset']; resumeReset: () => Promise<boolean>; management: ReturnType<typeof getNativeDataManagement>; backup: ReturnType<typeof getLocalBackupSession>; adapter: Adapter; startup: ReturnType<typeof getAccountStorageStartup>; financialReady: () => boolean; getReminders: ReturnType<typeof getNativeV10DevelopmentOwner>['getReminders']; reconcileReminders: () => Promise<void> }>;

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
    return Object.freeze({ status: 'selected', reset: owner.reset, resumeReset: owner.reset.resume, management: getNativeDataManagement(owner, admission), backup: getLocalBackupSession(owner, admission), adapter: createIntegratedAccountScreenAdapter(owner, { automaticStartup: true }),
      startup: getAccountStorageStartup(owner), financialReady: () => owner.getSnapshot().status === 'runtime',
      getReminders: owner.getReminders, reconcileReminders: owner.reconcileReminders });
  } catch {
    return Object.freeze({ status: 'restart-required', adapter: null });
  }
}

const selection = selectV10Development();
// Selection is inert. Fence a selected owner's preferences before any provider
// effect can persist values; blocked/nonselected modes issue no maintenance gate.
const preferenceStartup = selection.status === 'selected' ? preferenceAdmission.beginStartup() : null;
const AccountsContext = createContext<V10AccountsSelection | null>(null);

export function AccountsProvider({ children }: PropsWithChildren) {
  const { reloadAfterMaintenance: reloadTheme } = useAppTheme();
  const { reloadAfterMaintenance: reloadCurrency } = useCurrencyPreferences();
  const { reloadAfterMaintenance: reloadHaptics } = useHapticFeedback();
  const reloadPreferences = useRef({ reloadTheme, reloadCurrency, reloadHaptics });
  reloadPreferences.current = { reloadTheme, reloadCurrency, reloadHaptics };
  useEffect(() => {
    if (selection.status !== 'selected') return;
    const selected = selection;
    const unbindSynchronization = selected.reset.bindLiveSynchronization(async () => {
      const { reloadTheme, reloadCurrency, reloadHaptics } = reloadPreferences.current;
      const outcomes = await Promise.allSettled([
        reloadTheme(), reloadCurrency(), reloadHaptics(), reloadAccountGroupsAfterMaintenance(),
      ]);
      if (outcomes.some(result => result.status === 'rejected')) throw new Error('Preference synchronization incomplete');
    });
    const reconcile = () => { void selected.reconcileReminders().catch(() => {}); };
    const recover = () => { void selected.resumeReset().then(ok => {
      if (ok && selected.financialReady()) { try { preferenceStartup?.releaseVerified(); reconcile(); } catch { /* retain startup quarantine */ } }
    }).catch(() => false); };
    const unsubscribe = selected.startup.subscribe(() => {
      if (selected.startup.getSnapshot() === 'settled' && !selected.financialReady()) recover();
      if (selected.startup.getSnapshot() === 'settled' && selected.financialReady()) {
        try { preferenceStartup?.releaseVerified(); reconcile(); } catch { /* keep preference writes quarantined */ }
      }
    });
    if (selected.startup.getSnapshot() === 'settled' && selected.financialReady()) {
      try { preferenceStartup?.releaseVerified(); reconcile(); } catch { /* retain fence */ }
    }
    void selected.startup.start().then(() => { if (!selected.financialReady()) recover(); });
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void selected.reconcileReminders().catch(() => {});
    });
    return () => { listener.remove(); unsubscribe(); unbindSynchronization(); };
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
