import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import type { Money } from '../../domain/money/money';
import { useSyntheticAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { buildAccountOverview, formatAccountAmount, type AccountOverview } from './account-overview';
import { buildSampleAccountOverview } from './account-overview-preview';
import { useAccountEntryNavigation } from './use-account-entry-navigation';

export function useAccountTab() {
  const { onAdd, onOpenAccount } = useAccountEntryNavigation();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const { root, snapshot, synthetic, enableSynthetic } = useSyntheticAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const list = snapshot?.status === 'shared' ? snapshot.runtime : null;
  const current = snapshot?.status === 'shared' ? snapshot.value : null;
  const [showSample, setShowSample] = useState(false);
  const [pullingList, setPullingList] = useState<typeof list>(null);
  const activePull = useRef<{ list: NonNullable<typeof list> } | null>(null);
  useFocusEffect(useCallback(() => () => {
    activePull.current = null;
    setPullingList(null);
  }, [list]));
  const canPreview = __DEV__ && !synthetic;
  const preview = canPreview && showSample;
  let overview: AccountOverview | null = null;
  let message: string | null = 'Account storage is not active. Saved balances are unavailable.';
  let onRefresh: (() => void) | undefined;
  let refreshLabel = 'Retry account refresh';
  let onPullRefresh: (() => void) | undefined;
  const pending = snapshot?.status === 'legacy-recovery' ? snapshot.recovery : current?.recovery;
  function refreshList() {
    const now = root?.getSnapshot();
    if (!list || !navigation.isFocused() || now?.status !== 'shared' || now.runtime !== list) return;
    const live = list.getSnapshot();
    if (live.status !== 'ready' || live.busy || live.recovery || live.editor || !live.rows) return;
    if (activePull.current?.list === list) return;
    const presentation = { list };
    activePull.current = presentation;
    setPullingList(list);
    // Native threshold admission, exactly one haptic before the serialized read.
    tap();
    void list.refresh().catch(() => {}).finally(() => {
      if (activePull.current !== presentation) return;
      activePull.current = null;
      setPullingList(active => active === list ? null : active);
    });
  }
  if (snapshot?.status === 'idle' || snapshot?.status === 'error') {
    message = snapshot.status === 'error' ? 'Account storage could not be initialized. Do not reset storage.' : 'Account storage is ready to initialize.';
    if (snapshot.status === 'idle' || (snapshot.status === 'error' && snapshot.retryable)) onRefresh = () => {
      if (!navigation.isFocused() || !root || root.getSnapshot() !== snapshot) return;
      tap();
      void root.initialize();
    };
    refreshLabel = snapshot.status === 'error' ? 'Retry storage initialization' : 'Initialize synthetic account storage';
  } else if (pending) {
    message = snapshot?.status === 'legacy-recovery' ? 'Resolve the existing Cash save before upgrading storage.' : 'Account save recovery is required before new writes.';
  } else if (snapshot?.status === 'initializing' || current?.status === 'initializing') {
    message = 'Loading accounts...';
  } else if (current?.status === 'ready' && current.rows) {
    message = null;
    if (!current.editor && (!current.busy || pullingList === list)) onPullRefresh = refreshList;
  }
  try {
    const rows = current?.status === 'ready' && !pending ? current.rows : null;
    const format = (money: Money) => formatAccountAmount(money, preferences);
    if (preview) {
      overview = buildSampleAccountOverview(preferences.mainCode, format);
      message = 'Sample accounts only. These are not saved financial records.';
    } else if (rows) overview = buildAccountOverview(rows, preferences.mainCode, format);
  } catch { overview = null; message = 'Account totals could not be verified.'; }
  function recover(action: 'inspect' | 'resume' | 'cancel' | 'acknowledge') {
    if (!navigation.isFocused() || !root || root.getSnapshot() !== snapshot || !pending) return;
    if (action !== 'inspect' && (action === 'acknowledge' ? pending.status !== 'committed' : pending.status !== 'prepared')) return;
    if (snapshot?.status === 'legacy-recovery' && !snapshot.busy) {
      tap();
      void root.recoverLegacy(action, snapshot.recovery);
    } else if (snapshot?.status === 'shared' && snapshot.value.status === 'recovering' && snapshot.value.recovery && !snapshot.value.busy && !snapshot.value.editor) {
      tap();
      void snapshot.runtime.recover(action, snapshot.value.recovery);
    }
  }
  const recovery = pending && synthetic ? {
    message: pending.status === 'unknown' ? 'Recovery could not be verified. Retry inspection or restart the test app; do not reset storage.'
      : (pending.status === 'prepared' ? 'Pending synthetic ' : 'Committed synthetic ') +
        (pending.command.kind === 'bank' ? 'Bank: ' : 'Cash: ') +
        pending.command.name + ' | ' + pending.command.currency + ' ' + pending.command.openingAmount + ' | ' + pending.command.effectiveDate,
    blocked: snapshot?.status === 'legacy-recovery' ? snapshot.busy : !!(current?.busy || current?.editor),
    onInspect: () => recover('inspect'),
    onResume: pending.status === 'prepared' ? () => recover('resume') : undefined,
    onCancel: pending.status === 'prepared' ? () => recover('cancel') : undefined,
    onAcknowledge: pending.status === 'committed' ? () => recover('acknowledge') : undefined,
  } : undefined;
  const syntheticWarning = synthetic ? 'Synthetic test storage only. Do not enter real financial data.' : null;
  if (syntheticWarning && message !== null) message = syntheticWarning + ' ' + message;
  const footerNotice = message === null ? syntheticWarning : null;
  const refreshing = !!onPullRefresh && pullingList === list && list !== null;
  return { onAdd, overview, message, footerNotice, preview, onRefresh, refreshLabel, onPullRefresh, refreshing, recovery,
    onEnableSynthetic: !synthetic && enableSynthetic ? () => {
      if (!navigation.isFocused()) return;
      tap();
      enableSynthetic();
    } : undefined, onOpenAccount: (accountId: string) => {
      if (overview?.groups.some(group => group.rows.some(row => row.id === accountId))) onOpenAccount({ accountId, source: preview ? 'sample' : 'saved' });
    }, onTogglePreview: canPreview ? () => {
      if (!navigation.isFocused()) return;
      tap();
      setShowSample(value => !value);
    } : undefined };
}
