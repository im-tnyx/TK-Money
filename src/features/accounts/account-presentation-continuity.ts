import type { IntegratedV10Snapshot } from '../../platform/accounts/isolated-account-upgrade-orchestrator';

/** Display memory only. A retained value never grants an entry, read or write
 * capability. Context changes and failed verification retire it immediately. */
export function createAccountPresentationContinuity<T>() {
  let keys: readonly unknown[] | null = null;
  let value: T | null = null;
  function clear() { keys = null; value = null; }
  return Object.freeze({
    clear,
    select(context: readonly unknown[] | null, verified: T | null, pending: boolean) {
      if (!context) { clear(); return null; }
      if (!keys || keys.length !== context.length || keys.some((key, i) => key !== context[i])) {
        clear(); keys = [...context];
      }
      if (verified !== null) { value = verified; return Object.freeze({ value, retained: false }); }
      if (pending && value !== null) return Object.freeze({ value, retained: true });
      clear(); return null;
    },
  });
}

/** Known in-flight work may briefly expose its own prepared/committed Bank
 * marker. Unknown or settled recovery is never a display-continuity permit. */
export function accountPresentationPending(shown: IntegratedV10Snapshot): boolean {
  if (shown.status !== 'runtime') return false;
  const state = shown.value;
  if (!state.busy || state.editor || !state.rows || state.recovery || state.bankRecovery?.status === 'unknown') return false;
  if (state.bankRecovery && state.bankManagement?.status !== 'pending') return false;
  return state.status === 'ready' || (state.status === 'recovering' && state.bankManagement?.status === 'pending');
}
