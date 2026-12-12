import type { IntegratedV10Runtime, IntegratedV10Snapshot, createIsolatedV10AccountComposition } from '../../platform/accounts/isolated-account-upgrade-orchestrator';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import type { AccountDetailTarget } from './application/account-history';
import { dispatchIntegratedAccountAction, getIntegratedAccountStatus, type IntegratedAccountAction } from './account-recovery-presentation';

type ScreenOwner = Pick<ReturnType<typeof createIsolatedV10AccountComposition>,
  'getSnapshot' | 'subscribe' | 'initialize' | 'continueUpgrade' | 'inspect' | 'recover'>;
type RuntimeSnapshot = Extract<IntegratedV10Snapshot, { status: 'runtime' }>;
export type IntegratedAccountScreenTarget = Readonly<{ kind: 'add' | 'manage' }> |
  Readonly<{ kind: 'detail' } & AccountDetailTarget>;
export type IntegratedAccountEntry = Readonly<{ snapshot: RuntimeSnapshot; target: IntegratedAccountScreenTarget }>;

/** One facade for an explicitly supplied composition. No provider lookup,
 * new owner, raw storage, navigation side effect, or fallback runtime.
 * Entry tickets are transient in-memory capabilities, not route parameters.
 * Existing focus-scoped navigation and editor lease gates still own dispatch. */
export function createIntegratedAccountScreenAdapter(owner: ScreenOwner, options: Readonly<{ automaticStartup?: boolean }> = {}) {
  const issued = new WeakSet<IntegratedAccountEntry>();
  function getRuntime(shown: IntegratedV10Snapshot): IntegratedV10Runtime | null {
    if (owner.getSnapshot() !== shown || shown.status !== 'runtime' ||
        shown.runtime.getSnapshot() !== shown.value) return null;
    return shown.runtime;
  }
  function ready(shown: IntegratedV10Snapshot): shown is RuntimeSnapshot {
    return shown.status === 'runtime' && getRuntime(shown) !== null &&
      getIntegratedAccountStatus(shown).entryAllowed;
  }
  function allowsTarget(shown: RuntimeSnapshot, target: IntegratedAccountScreenTarget): boolean {
    if (target.kind === 'add' || target.kind === 'manage') return true;
    return target.kind === 'detail' && target.source === 'saved' &&
      shown.value.rows?.some(row => row.account.id === target.accountId && row.account.status === 'active') === true;
  }
  function captureEntry(shown: IntegratedV10Snapshot, target: IntegratedAccountScreenTarget,
      isFocused: () => boolean): IntegratedAccountEntry | null {
    if (!isFocused() || !ready(shown) || !allowsTarget(shown, target)) return null;
    const entry = Object.freeze({ snapshot: shown, target: Object.freeze({ ...target }) });
    issued.add(entry);
    return entry;
  }
  function isEntryCurrent(entry: IntegratedAccountEntry, isFocused: () => boolean): boolean {
    return issued.has(entry) && isFocused() && ready(entry.snapshot) && allowsTarget(entry.snapshot, entry.target);
  }
  return Object.freeze({
    getSnapshot: () => owner.getSnapshot(),
    subscribe: (listener: () => void) => owner.subscribe(listener),
    // An attached editor must retain its exact runtime across its own busy
    // publications. Runtime presence alone never grants new screen entry.
    getRuntime,
    getStatus(shown: IntegratedV10Snapshot) {
      if (options.automaticStartup && shown.status === 'idle' && owner.getSnapshot() === shown) {
        return Object.freeze({ message: 'Synthetic test storage only. Account storage is starting automatically.',
          entryAllowed: false, recovery: null, rootAction: null });
      }
      return getIntegratedAccountStatus(owner.getSnapshot() === shown ? shown : null);
    },
    getOverview(shown: IntegratedV10Snapshot, preferences: CurrencyPreferences) {
      if (!ready(shown)) return null;
      const overview = shown.runtime.getOverview(preferences);
      return ready(shown) ? overview : null;
    },
    captureEntry,
    isEntryCurrent,
    async readDetail(entry: IntegratedAccountEntry, isSelected: (entry: IntegratedAccountEntry) => boolean,
        isFocused: () => boolean) {
      // Caller supplies the live selection/focus epoch, not just the ID.
      const current = () => isSelected(entry) && isEntryCurrent(entry, isFocused);
      if (entry.target.kind !== 'detail' || !current()) return null;
      try {
        const history = await entry.snapshot.runtime.readHistory(entry.target.accountId, entry.snapshot.value.revision);
        return current() ? history : null;
      } catch (error) {
        if (!current()) return null;
        throw error; // Current read failure remains an explicit UI error.
      }
    },
    dispatchRecovery(shown: IntegratedV10Snapshot, action: IntegratedAccountAction,
        isFocused: () => boolean, onAdmitted: () => void) {
      if (options.automaticStartup && (action === 'initialize' || action === 'continue-upgrade')) return null;
      return dispatchIntegratedAccountAction(owner, shown, action, isFocused, onAdmitted);
    },
  });
}
