import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import type { Money } from '../../domain/money/money';
import { useAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { buildAccountOverview, formatAccountAmount, type AccountOverview } from './account-overview';
import { buildSampleAccountOverview } from './account-overview-preview';
import { useAccountEntryNavigation } from './use-account-entry-navigation';
import type { CashListSnapshot } from './groups/cash/cash-list-controller';

const subscribeUnavailable = () => () => {};
const unavailableSnapshot = (): CashListSnapshot | null => null;

export function useAccountTab() {
  const { onAdd, onOpenAccount } = useAccountEntryNavigation();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const { snapshot, recoveryBlocked, getRootSnapshot, initialize, recoverCash, synthetic, enableSynthetic } = useAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const list = snapshot.status === 'ready' ? snapshot.runtime.list : null;
  const current = useSyncExternalStore<CashListSnapshot | null>(list?.subscribe ?? subscribeUnavailable, list?.getSnapshot ?? unavailableSnapshot, list?.getSnapshot ?? unavailableSnapshot);
  const [showSample, setShowSample] = useState(false);
  // Native RefreshControl owns pull progress and reset; only admitted reads own refreshing.
  const [pullingList, setPullingList] = useState<typeof list>(null);
  const activePull = useRef<{ list: NonNullable<typeof list> } | null>(null);
  useFocusEffect(useCallback(() => () => {
    activePull.current = null;
    setPullingList(null);
  }, [list]));
  const canPreview = __DEV__ && snapshot.status === 'blocked';
  const preview = canPreview && showSample;
  const model = current?.read.model;
  let overview: AccountOverview | null = null;
  let message: string | null = 'Account storage is not active. Saved balances are unavailable.';
  let onRefresh: (() => void) | undefined;
  let refreshLabel = 'Retry account refresh';
  let onPullRefresh: (() => void) | undefined;
  const pending = snapshot.status === 'ready' || snapshot.status === 'recovering' ? snapshot.recovery : undefined;
  function refreshList(fromPull: boolean) {
    const now = getRootSnapshot();
    if (!list || !navigation.isFocused() || now.status !== 'ready' || now.recovery || now.runtime.list !== list) return;
    const live = list.getSnapshot();
    if (live.busy || (fromPull ? live.read.status !== 'ready' && live.read.status !== 'empty' : live.read.status !== 'error')) return;
    if (!fromPull) { void list.refresh().catch(() => {}); return; }
    if (activePull.current?.list === list) return;
    const presentation = { list };
    activePull.current = presentation;
    setPullingList(list);
    // Native onRefresh is the threshold admission event. One haptic, then the read.
    tap();
    void list.refresh().catch(() => {}).finally(() => {
      if (activePull.current !== presentation) return;
      activePull.current = null;
      setPullingList(active => active === list ? null : active);
    });
  }
  if (snapshot.status === 'idle' || snapshot.status === 'error') {
    message = snapshot.status === 'error' ? 'Account storage could not be initialized.' : 'Account storage is ready to initialize.';
    onRefresh = () => { void initialize(); };
    refreshLabel = snapshot.status === 'error' ? 'Retry storage initialization' : 'Initialize synthetic Cash storage';
  } else if (snapshot.status === 'recovering') {
    message = 'Cash save recovery is required before new writes.';
  } else if (snapshot.status === 'initializing' || current?.read.status === 'loading') {
    message = 'Loading accounts...';
  } else if (list && current) {
    // Keep normal lists free of a manual button; retain an accessible retry
    // only for an actual read error. Recovery has its own explicit controls.
    if (!pending) {
      if (current.read.status === 'error' && !current.busy) onRefresh = () => refreshList(false);
      else if (current.read.status === 'ready' || current.read.status === 'empty' || current.read.status === 'refreshing') onPullRefresh = () => refreshList(true);
    }
    // A verified list needs no routine banner, including during a pull refresh.
    if (current.read.status === 'error') message = 'Balances are unavailable. Retry refresh.';
    else if (pending) message = 'Cash save recovery is required before new writes.';
    else if (current.read.status === 'ready' || current.read.status === 'empty' || current.read.status === 'refreshing') message = null;
  }
  try {
    const rows = model && current?.read.status !== 'error' ? model.active : null;
    const format = (money: Money) => formatAccountAmount(money, preferences);
    if (preview) {
      overview = buildSampleAccountOverview(preferences.mainCode, format);
      message = 'Sample accounts only. These are not saved financial records.';
    } else if (rows) overview = buildAccountOverview(rows, preferences.mainCode, format);
  } catch { overview = null; message = 'Account totals could not be verified.'; }
  const recovery = pending && synthetic ? {
    message: pending.status === 'unknown' ? 'Recovery could not be verified. Retry inspection or restart the test app; do not reset storage.'
      : (pending.status === 'prepared' ? 'Pending synthetic Cash: ' : 'Committed synthetic Cash: ') +
        pending.command.name + ' | ' + pending.command.currency + ' ' + pending.command.openingAmount + ' | ' + pending.command.effectiveDate,
    blocked: recoveryBlocked,
    onInspect: () => { void recoverCash('inspect', pending); },
    onResume: pending.status === 'prepared' ? () => { void recoverCash('resume', pending); } : undefined,
    onCancel: pending.status === 'prepared' ? () => { void recoverCash('cancel', pending); } : undefined,
    onAcknowledge: pending.status === 'committed' ? () => { void recoverCash('acknowledge', pending); } : undefined,
  } : undefined;
  const syntheticWarning = synthetic ? 'Synthetic test storage only. Do not enter real financial data.' : null;
  if (syntheticWarning && message !== null) message = syntheticWarning + ' ' + message;
  const footerNotice = message === null ? syntheticWarning : null;
  const refreshing = !!onPullRefresh && pullingList === list;
  return { onAdd, overview, message, footerNotice, preview, onRefresh, refreshLabel, onPullRefresh, refreshing, recovery, onEnableSynthetic: snapshot.status === 'blocked' ? enableSynthetic : undefined, onOpenAccount: (accountId: string) => {
    if (overview?.groups.some(group => group.rows.some(row => row.id === accountId))) onOpenAccount({ accountId, source: preview ? 'sample' : 'saved' });
  }, onTogglePreview: canPreview ? () => setShowSample(value => !value) : undefined };
}
