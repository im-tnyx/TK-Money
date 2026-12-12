import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useNavigation } from 'expo-router';
import { createAccountPresentationContinuity } from './account-presentation-continuity';
import type { AccountOverview } from './account-overview';
import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { buildIntegratedAccountOverviewPresentation, requestIntegratedOverviewRefresh,
  type IntegratedOverviewAdapter } from './integrated-account-overview-presentation';
import type { IntegratedAccountEntry } from './integrated-account-screen-adapter';

type Pull = Readonly<{ runtime: NonNullable<ReturnType<IntegratedOverviewAdapter['getRuntime']>> }>;

export function useIntegratedAccountOverview(adapter: IntegratedOverviewAdapter, onEntry: (entry: IntegratedAccountEntry) => void,
    isSceneCurrent: () => boolean = () => true, entryRoutesReady = true) {
  const shown = useSyncExternalStore(adapter.subscribe, adapter.getSnapshot, adapter.getSnapshot);
  const navigation = useNavigation(), { tap } = useHapticFeedback();
  const currency = useCurrencyPreferences();
  const gate = useMemo(createSettingsNavigationGate, [adapter]);
  const continuity = useMemo(() => createAccountPresentationContinuity<AccountOverview>(), [adapter]);
  const live = useRef({ adapter, onEntry });
  useLayoutEffect(() => { live.current = { adapter, onEntry }; }, [adapter, onEntry]);
  const focusRef = useRef<object | null>(null);
  const [focus, setFocus] = useState<object | null>(null);
  const activePull = useRef<Pull | null>(null);
  const [pulling, setPulling] = useState<Pull | null>(null);
  useFocusEffect(useCallback(() => {
    const token = {};
    focusRef.current = token;
    gate.reset();
    setFocus(token);
    return () => {
      focusRef.current = null;
      gate.reset();
      activePull.current = null;
      setPulling(null);
      continuity.clear();
    };
  }, [gate]));
  const isFocused = () => focus !== null && focusRef.current === focus &&
    live.current.adapter === adapter && navigation.isFocused() && isSceneCurrent();
  const preferences = currency.isReady && !currency.hasReadError ? currency.preferences : null;
  const isCurrencyCurrent = () => {
    const now = currency.getSnapshot();
    return preferences !== null && now.isReady && !now.hasReadError && now.preferences === preferences;
  };
  const runtime = adapter.getRuntime(shown);
  const refreshing = !!pulling && activePull.current === pulling && runtime === pulling.runtime &&
    shown.status === 'runtime' && shown.value.busy && !shown.value.recovery && !shown.value.bankRecovery;
  function pull() {
    if (!runtime || !isFocused() || activePull.current) return;
    const token = { runtime };
    activePull.current = token;
    const result = requestIntegratedOverviewRefresh(adapter, shown, isFocused, tap);
    if (!result) {
      if (activePull.current === token) activePull.current = null;
      return;
    }
    if (activePull.current === token) setPulling(token);
    void result.finally(() => {
      if (activePull.current !== token) return;
      activePull.current = null;
      setPulling(current => current === token ? null : current);
    });
  }
  return buildIntegratedAccountOverviewPresentation(adapter, shown, {
    continuity, scope: focus, preferences, isCurrencyCurrent, isFocused, gate, tap, refreshing, onPullRefresh: pull, entryRoutesReady,
    onEntry: entry => live.current.onEntry(entry),
  });
}
