import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { Animated, Easing, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { accountListTokens, spacing } from '../../shared/theme/tokens';
import type { Money } from '../../domain/money/money';
import { useAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { buildAccountOverview, formatAccountAmount, type AccountOverview } from './account-overview';
import { buildSampleAccountOverview } from './account-overview-preview';
import { useAccountEntryNavigation } from './use-account-entry-navigation';
import type { CashListSnapshot } from './groups/cash/cash-list-controller';

const subscribeUnavailable = () => () => {};
const unavailableSnapshot = (): CashListSnapshot | null => null;

// UI visibility only: a fast local read must not hide an admitted pull before it paints.
const MIN_PULL_PRESENTATION_MS = 300;

/** One in-flow indicator owns its own clearance. On exit, fade before
 * releasing height, so the content can never rise over a painted spinner. */
function useRefreshIndicator(refreshing: boolean) {
  const reduceMotion = useReduceMotion();
  const height = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    if (reduceMotion) {
      if (refreshing) {
        height.setValue(accountListTokens.refreshClearance);
        opacity.setValue(1);
      } else {
        opacity.setValue(0);
        height.setValue(0);
      }
      setVisible(refreshing);
      return;
    }
    const animate = (value: Animated.Value, toValue: number, duration: number) => Animated.timing(value, {
      toValue, duration, easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // height and opacity share one layout transition
      isInteraction: false,
    });
    if (refreshing) setVisible(true);
    const motion = refreshing
      ? Animated.parallel([animate(height, accountListTokens.refreshClearance, 180), animate(opacity, 1, 180)])
      : Animated.sequence([animate(opacity, 0, 120), animate(height, 0, 180)]);
    motion.start(({ finished }) => {
      if (active && finished && !refreshing) setVisible(false);
    });
    return () => { active = false; motion.stop(); };
  }, [height, opacity, refreshing, reduceMotion]);

  return { height, opacity, visible };
}

export function useAccountTab() {
  const { onAdd, onOpenAccount } = useAccountEntryNavigation();
  const navigation = useNavigation();
  const { tap } = useHapticFeedback();
  const { snapshot, recoveryBlocked, getRootSnapshot, initialize, recoverCash, synthetic, enableSynthetic } = useAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const list = snapshot.status === 'ready' ? snapshot.runtime.list : null;
  const current = useSyncExternalStore<CashListSnapshot | null>(list?.subscribe ?? subscribeUnavailable, list?.getSnapshot ?? unavailableSnapshot, list?.getSnapshot ?? unavailableSnapshot);
  const [showSample, setShowSample] = useState(false);
  // Native overscroll previews the same indicator; only an admitted pull reads storage.
  const [pullingList, setPullingList] = useState<typeof list>(null);
  const [pullPreviewList, setPullPreviewList] = useState<typeof list>(null);
  const dragging = useRef(false);
  type PullPresentation = { list: NonNullable<typeof list>; startedAt: number; timer?: ReturnType<typeof setTimeout> };
  const activePull = useRef<PullPresentation | null>(null);
  useFocusEffect(useCallback(() => () => {
    dragging.current = false;
    const active = activePull.current;
    activePull.current = null;
    if (active?.timer !== undefined) clearTimeout(active.timer);
    setPullPreviewList(null);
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
    if (fromPull && activePull.current?.list === list) return;
    const request = list.refresh();
    if (!fromPull) { void request.catch(() => {}); return; }
    const previous = activePull.current;
    if (previous?.timer !== undefined) clearTimeout(previous.timer);
    const presentation: PullPresentation = { list, startedAt: Date.now() };
    activePull.current = presentation;
    setPullingList(list);
    tap();
    void request.catch(() => {}).finally(() => {
      if (activePull.current !== presentation) return;
      const finish = () => {
        if (activePull.current !== presentation) return;
        activePull.current = null;
        setPullingList(active => active === list ? null : active);
      };
      const remaining = Math.max(0, MIN_PULL_PRESENTATION_MS - (Date.now() - presentation.startedAt));
      // The read has already settled. Only the visible indicator is held.
      if (remaining > 0) presentation.timer = setTimeout(finish, remaining);
      else finish();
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
  const refreshIndicator = useRefreshIndicator(refreshing || (!!onPullRefresh && pullPreviewList === list));
  const onScrollBeginDrag = () => {
    dragging.current = true;
    setPullPreviewList(null);
  };
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!dragging.current) return;
    const previewPull = !!onPullRefresh && navigation.isFocused() && event.nativeEvent.contentOffset.y < -spacing.sm;
    setPullPreviewList(previewPull ? list : null);
  };
  const onScrollEndDrag = () => {
    dragging.current = false;
    setPullPreviewList(null);
  };
  return { onAdd, overview, message, footerNotice, preview, onRefresh, refreshLabel, onPullRefresh, refreshing, refreshIndicator, onScroll, onScrollBeginDrag, onScrollEndDrag, recovery, onEnableSynthetic: snapshot.status === 'blocked' ? enableSynthetic : undefined, onOpenAccount: (accountId: string) => {
    if (overview?.groups.some(group => group.rows.some(row => row.id === accountId))) onOpenAccount({ accountId, source: preview ? 'sample' : 'saved' });
  }, onTogglePreview: canPreview ? () => setShowSample(value => !value) : undefined };
}
