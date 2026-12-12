import { createAccountPresentationContinuity, accountPresentationPending } from './account-presentation-continuity';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import type { AccountOverview } from './account-overview';
import type { IntegratedV10Snapshot } from '../../platform/accounts/isolated-account-upgrade-orchestrator';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';
import { createSharedCashManagementView } from './application/shared-cash-management-view';
import type { CashListSnapshot } from './groups/cash/cash-list-controller';
import type { CashListModel } from './groups/cash/cash-list-model';
import { isCurrentCashManagementTarget, prepareCashManagementIntent, type CashManagementTarget } from './cash-management-intent';
import { hasBankManagementRevision, isCurrentBankManagementTarget, prepareBankManagementIntent, type BankManagementTarget } from './bank-management-intent';
import type { SharedAccountRow } from './application/shared-account-repository';
import { outcomeMessage, bankOutcomeMessage } from './account-management-outcome';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
type Snapshot = Extract<IntegratedV10Snapshot, { status: 'runtime' }>;
export type IntegratedManagementList = Readonly<{
  snapshot: Snapshot; cash: CashListSnapshot; model: CashListModel;
  bankActive: readonly SharedAccountRow[]; bankArchived: readonly SharedAccountRow[];
}>;
export type IntegratedManagementTarget = Readonly<{ list: IntegratedManagementList }> &
  (Readonly<{ lane: 'cash'; target: CashManagementTarget }> | Readonly<{ lane: 'bank'; target: BankManagementTarget }>);
type Kind = 'rename' | 'archive';

export type ReadOnlyManagementGroup = Readonly<{
  id: Exclude<AccountOverview['groups'][number]['id'], 'cash' | 'bank'>;
  label: string;
  rows: readonly Readonly<{ id: string; name: string; amount: string; description: string }>[];
}>;

/** Pin the exact saved Manage entry once. New list revisions may only be
 * observed from the original V10 runtime. Cash is a projection, not another
 * writer; Bank admission uses exact persisted metadata and runtime revisions. */
export function bindIntegratedManageAccounts(adapter: Adapter, entry: IntegratedAccountEntry, isSceneCurrent: () => boolean = () => true) {
  if (entry.target.kind !== 'manage' || !adapter.isEntryCurrent(entry, isSceneCurrent)) return null;
  const admitted = adapter.getRuntime(entry.snapshot);
  if (!admitted) return null;
  const runtime = admitted;
  const cash = createSharedCashManagementView(runtime);
  let cached: IntegratedManagementList | null = null;
  const issued = new WeakSet<IntegratedManagementTarget>();
  const presentation = createAccountPresentationContinuity<Readonly<{
    list: IntegratedManagementList; groups: readonly ReadOnlyManagementGroup[];
  }>>();
  const ownerCurrent = () => isSceneCurrent() && adapter.getRuntime(adapter.getSnapshot()) === runtime;
  function ready(shown: IntegratedV10Snapshot): shown is Snapshot {
    return isSceneCurrent() && shown.status === 'runtime' && adapter.getRuntime(shown) === runtime &&
      adapter.getStatus(shown).entryAllowed && cash.canManage();
  }
  function list(shown: IntegratedV10Snapshot): IntegratedManagementList | null {
    if (!ready(shown)) return null;
    if (cached?.snapshot === shown) return cached;
    const projection = cash.list.getSnapshot();
    if (projection.revision !== shown.value.revision || projection.busy ||
        (projection.read.status !== 'ready' && projection.read.status !== 'empty')) return null;
    const bankRows = shown.value.rows?.filter(row => row.account.type === 'bank') ?? [];
    if (shown.value.bankManagement === undefined || !bankRows.every(hasBankManagementRevision)) return null;
    const next = Object.freeze({ snapshot: shown, cash: projection, model: projection.read.model,
      bankActive: Object.freeze(bankRows.filter(row => row.account.status === 'active')),
      bankArchived: Object.freeze(bankRows.filter(row => row.account.status === 'archived')) });
    if (!ready(shown)) return null;
    cached = next;
    return next;
  }
  function currentList(displayed: IntegratedManagementList) {
    return displayed === cached && ready(displayed.snapshot) && cash.list.getSnapshot() === displayed.cash;
  }
  // Reuse the exact verified Overview projection, including debt/principal
  // semantics and currency formatting. No management target, command or
  // write action is created for the other four groups.
  function readOnlyGroups(displayed: IntegratedManagementList, preferences: CurrencyPreferences): readonly ReadOnlyManagementGroup[] | null {
    if (!currentList(displayed)) return null;
    const overview = adapter.getOverview(displayed.snapshot, preferences);
    if (!overview || !currentList(displayed)) return null;
    const groups: ReadOnlyManagementGroup[] = [];
    for (const group of overview.groups) {
      const id = group.id;
      if (id === 'cash' || id === 'bank') continue;
      const rows = group.rows.map(row => Object.freeze({
        id: row.id, name: row.name,
        amount: id === 'credit-card' ? row.creditColumns?.outstanding.amount ?? row.amount
          : id === 'loan' ? row.loanOutstanding?.amount ?? row.amount : row.amount,
        description: id === 'credit-card' ? row.creditColumns ? 'Outstanding balance' : 'Net balance'
          : id === 'loan' ? row.loanOutstanding ? 'Outstanding principal' : 'Net balance'
          : id === 'investment' ? 'Recorded position' : 'Balance',
      }));
      groups.push(Object.freeze({ id, label: group.label, rows: Object.freeze(rows) }));
    }
    return currentList(displayed) ? Object.freeze(groups) : null;
  }
  function capture(displayed: IntegratedManagementList, lane: 'cash' | 'bank', id: string,
      focused: () => boolean): IntegratedManagementTarget | null {
    if (!focused() || !currentList(displayed)) return null;
    const revision = displayed.snapshot.value.revision;
    if (lane === 'cash') {
      const row = displayed.model.active.find(item => item.account.id === id);
      if (!row) return null;
      const target = Object.freeze({ row, revision });
      if (!isCurrentCashManagementTarget(target, displayed.cash)) return null;
      const result = Object.freeze({ list: displayed, lane, target });
      issued.add(result);
      return result;
    }
    const row = displayed.bankActive.find(item => item.account.id === id);
    if (!row) return null;
    const target = Object.freeze({ row, revision });
    if (!isCurrentBankManagementTarget(target, displayed.snapshot.value)) return null;
    const result = Object.freeze({ list: displayed, lane, target });
    issued.add(result);
    return result;
  }
  function currentTarget(displayed: IntegratedManagementTarget) {
    if (!issued.has(displayed) || !currentList(displayed.list)) return false;
    return displayed.lane === 'cash' ? isCurrentCashManagementTarget(displayed.target, displayed.list.cash)
      : isCurrentBankManagementTarget(displayed.target, displayed.list.snapshot.value);
  }
  function intent(displayed: IntegratedManagementTarget, kind: Kind, name: string) {
    if (!currentTarget(displayed)) return null;
    if (displayed.lane === 'cash') {
      const command = prepareCashManagementIntent(displayed.target, displayed.list.cash, kind, name);
      return command ? { lane: 'cash' as const, command } : null;
    }
    const command = prepareBankManagementIntent(displayed.target, displayed.list.snapshot.value, kind, name);
    return command ? { lane: 'bank' as const, command } : null;
  }
  function claim(result: Promise<boolean>, shown: IntegratedV10Snapshot, onAdmitted: () => void) {
    if (adapter.getSnapshot() === shown) {
      void result.catch(() => false);
      return null;
    }
    try { onAdmitted(); } catch { /* Feedback cannot undo an admitted action. */ }
    return result;
  }
  function dispatch(displayed: IntegratedManagementTarget, kind: Kind, name: string,
      selected: () => boolean, onAdmitted: () => void): Promise<boolean> | null {
    if (!selected()) return null;
    const prepared = intent(displayed, kind, name);
    if (!prepared || !selected() || !currentTarget(displayed)) return null;
    const revision = displayed.target.revision;
    const result = prepared.lane === 'cash' ? cash.manage(prepared.command, revision)
      : runtime.manageBankMetadata(prepared.command, revision);
    return claim(result, displayed.list.snapshot, onAdmitted);
  }
  function refresh(shown: IntegratedV10Snapshot, focused: () => boolean, onAdmitted: () => void) {
    if (!focused() || !ready(shown)) return null;
    return claim(runtime.refresh(), shown, onAdmitted);
  }
  function captureAdd(displayed: IntegratedManagementList, focused: () => boolean) {
    return currentList(displayed) ? adapter.captureEntry(displayed.snapshot, { kind: 'add' }, focused) : null;
  }
  function display(shown: IntegratedV10Snapshot, preferences: CurrencyPreferences, scope: object | null) {
    if (!scope || adapter.getSnapshot() !== shown || !ownerCurrent()) { presentation.clear(); return null; }
    try {
      const verified = list(shown), groups = verified && readOnlyGroups(verified, preferences);
      return presentation.select([scope, preferences], verified && groups ? { list: verified, groups } : null,
        accountPresentationPending(shown));
    } catch { presentation.clear(); return null; }
  }
  return Object.freeze({ display, clearDisplay: presentation.clear, list, ready, ownerCurrent, currentList, readOnlyGroups, capture, currentTarget, intent, dispatch, refresh, captureAdd,
    outcome(lane: IntegratedManagementTarget['lane'], kind: Kind) {
      const now = runtime.getSnapshot();
      if (!ownerCurrent() || now.busy || now.editor) return 'The outcome could not be verified. Check recovery on Account before trying again.';
      return lane === 'cash' ? outcomeMessage(now.management, kind) : bankOutcomeMessage(now, kind);
    },
  });
}
export type IntegratedManagementBinding = NonNullable<ReturnType<typeof bindIntegratedManageAccounts>>;
