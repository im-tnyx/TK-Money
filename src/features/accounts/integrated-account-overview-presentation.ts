import { createAccountPresentationContinuity, accountPresentationPending } from './account-presentation-continuity';
import type { IntegratedV10Snapshot } from '../../platform/accounts/isolated-account-upgrade-orchestrator';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import type { createSettingsNavigationGate } from '../settings/settings-navigation';
import { canRecoverAccount, type IntegratedAccountAction, type AccountRecoveryPresentation } from './account-recovery-presentation';
import type { AccountOverview } from './account-overview';
import type { IntegratedAccountEntry, IntegratedAccountScreenTarget, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

export type IntegratedOverviewAdapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;

/** Presentation contract shared by the live overview and explicit read fixtures.
 * Callers may use asynchronous dispatch, but the view owns only void actions. */
export type AccountOverviewScreenModel = Readonly<{
  overview: AccountOverview | null;
  processing?: boolean;
  message: string | null;
  addDisabled: boolean;
  footerNotice: string | null;
  onAdd: () => void;
  onOpenAccount: (accountId: string) => void;
  onRefresh: (() => void) | undefined;
  refreshLabel: string;
  onPullRefresh: (() => void) | undefined;
  refreshing: boolean;
  recovery: (AccountRecoveryPresentation & Readonly<{
    onInspect: () => void;
    onResume: (() => void) | undefined;
    onCancel: (() => void) | undefined;
    onAcknowledge: (() => void) | undefined;
  }>) | undefined;
}>;
type Options = Readonly<{
  preferences: CurrencyPreferences | null;
  isCurrencyCurrent: () => boolean;
  isFocused: () => boolean;
  onEntry: (entry: IntegratedAccountEntry) => void;
  gate: ReturnType<typeof createSettingsNavigationGate>;
  tap: () => void;
  refreshing: boolean;
  onPullRefresh: () => void;
  entryRoutesReady?: boolean;
  continuity?: ReturnType<typeof createAccountPresentationContinuity<AccountOverview>>;
  scope?: object | null;
}>;
const warning = 'Synthetic test storage only. Do not enter real financial data. ';

/** Only a current ready view can claim the existing serialized refresh.
 * Feedback follows synchronous busy publication, not an ignored pull. */
export function requestIntegratedOverviewRefresh(adapter: IntegratedOverviewAdapter, shown: IntegratedV10Snapshot,
    isFocused: () => boolean, tap: () => void): Promise<boolean> | null {
  if (!isFocused() || !adapter.getStatus(shown).entryAllowed) return null;
  const runtime = adapter.getRuntime(shown);
  if (!runtime) return null;
  const result = runtime.refresh().catch(() => false);
  if (adapter.getSnapshot() === shown) return null;
  try { tap(); } catch { /* Feedback cannot undo the read admission. */ }
  return result;
}

/** Existing AccountScreen props from one explicitly injected V10 adapter.
 * No sample/legacy fallback or new balance calculation. The caller owns
 * route focus, the existing navigation gate and pull indicator. */
export function buildIntegratedAccountOverviewPresentation(adapter: IntegratedOverviewAdapter,
    shown: IntegratedV10Snapshot, options: Options): AccountOverviewScreenModel {
  const status = adapter.getStatus(shown);
  let overview: AccountOverview | null = null;
  let message = status.message;
  if (status.entryAllowed) {
    try {
      const currencyReady = options.preferences !== null && options.isCurrencyCurrent();
      if (currencyReady && options.preferences) overview = adapter.getOverview(shown, options.preferences);
      if (!overview) message = warning + (currencyReady
        ? 'Account totals could not be verified.' : 'Currency preferences unavailable.');
    } catch { message = warning + 'Account totals could not be verified.'; }
  }
  const retained = options.continuity?.select(
    options.scope && options.isFocused() && options.preferences && options.isCurrencyCurrent() && adapter.getRuntime(shown)
      ? [adapter, adapter.getRuntime(shown), options.scope, options.preferences] : null,
    overview, accountPresentationPending(shown));
  if (retained) { overview = retained.value; message = null; }
  const processing = retained?.retained === true;
  const addDisabled = options.entryRoutesReady === false || !status.entryAllowed || overview === null;
  function enter(target: IntegratedAccountScreenTarget) {
    if (addDisabled || !options.isCurrencyCurrent()) return;
    if (target.kind === 'detail' && !overview?.groups.some(group => group.rows.some(row => row.id === target.accountId))) return;
    const ticket = adapter.captureEntry(shown, target, options.isFocused);
    if (!ticket) return;
    options.gate.open(() => {
      if (!adapter.isEntryCurrent(ticket, options.isFocused) || !options.isCurrencyCurrent()) return;
      options.onEntry(ticket);
      // The shared TopBar owns Add feedback; only admitted row entry taps here.
      if (target.kind === 'detail') {
        try { options.tap(); } catch { /* Do not reopen an admitted navigation gate. */ }
      }
    }, () => {});
  }
  function dispatch(action: IntegratedAccountAction) {
    return adapter.dispatchRecovery(shown, action, options.isFocused, options.tap)?.catch(() => false) ?? null;
  }
  const pending = status.recovery;
  const recovery = pending ? {
    ...pending,
    onInspect: () => dispatch('inspect'),
    onResume: canRecoverAccount(pending, 'resume') ? () => dispatch('resume') : undefined,
    onCancel: canRecoverAccount(pending, 'cancel') ? () => dispatch('cancel') : undefined,
    onAcknowledge: canRecoverAccount(pending, 'acknowledge') ? () => dispatch('acknowledge') : undefined,
  } : undefined;
  const rootAction = status.rootAction;
  return {
    overview, message, addDisabled, processing,
    footerNotice: message === null ? warning.trim() : null,
    onAdd: () => enter({ kind: 'add' }),
    onOpenAccount: (accountId: string) => enter({ kind: 'detail', source: 'saved', accountId }),
    onRefresh: rootAction ? () => dispatch(rootAction.action) : undefined,
    refreshLabel: rootAction?.label ?? 'Retry account refresh',
    onPullRefresh: status.entryAllowed || options.refreshing ? options.onPullRefresh : undefined,
    refreshing: options.refreshing,
    recovery,
  };
}
