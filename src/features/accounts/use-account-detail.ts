import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useAccountsRoot } from '../../platform/accounts/accounts-provider';
import { currencyInfo } from '../../shared/currency/currency-catalog';
import { resolveNumberGrouping, subCurrencyDisplay } from '../../shared/currency/currency-preference';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { buildAccountDetail, parseAccountDetailTarget, type AccountDetailModel } from './account-detail-model';
import { formatExactAccountAmount } from './account-overview';
import { sampleAccountHistory } from './account-overview-preview';
import type { AccountHistory } from './application/account-history';

type ReadState = Readonly<{ accountId: string; retry: number; status: 'loading' | 'missing' | 'error' | 'ready'; history: AccountHistory | null }>;

export function useAccountDetail() {
  const { accountId: idParam, source: sourceParam } = useLocalSearchParams();
  const target = parseAccountDetailTarget(idParam, sourceParam);
  const accountId = target?.accountId;
  const source = target?.source;
  const router = useRouter();
  const gate = useRef(createSettingsNavigationGate());
  const { snapshot, readCashHistory, synthetic } = useAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const [read, setRead] = useState<ReadState | null>(null);
  const [retry, setRetry] = useState(0);
  const rootStatus = snapshot.status;
  useFocusEffect(useCallback(() => { gate.current.reset(); }, []));
  useFocusEffect(useCallback(() => {
    if (!accountId || source !== 'saved' || rootStatus !== 'ready') return;
    let active = true;
    setRead({ accountId, retry, status: 'loading', history: null });
    void readCashHistory(accountId).then(history => {
      if (active) setRead({ accountId, retry, status: history ? 'ready' : 'missing', history });
    }, () => {
      if (active) setRead({ accountId, retry, status: 'error', history: null });
    });
    return () => { active = false; };
  }, [accountId, source, rootStatus, readCashHistory, retry]));

  // Reject stale results for a different account or retry, even before the next effect runs.
  const current = read?.accountId === accountId && read?.retry === retry ? read : null;
  let model: AccountDetailModel | null = null;
  let message = 'Account is unavailable.';
  let onRetry: (() => void) | undefined;
  try {
    let history: AccountHistory | null = null;
    if (target?.source === 'sample' && __DEV__ && rootStatus === 'blocked') {
      history = sampleAccountHistory(target.accountId);
      message = history ? 'Sample account only. These are not saved transactions.' : 'Sample account not found.';
    } else if (target?.source === 'saved' && rootStatus === 'ready') {
      history = current?.status === 'ready' ? current.history : null;
      message = current?.status === 'missing' ? 'Account not found or inactive.' : current?.status === 'error' ? 'Transaction history could not be verified.' : history ? 'All posted movements, including opening balances, transfers and reversals.' : 'Loading transaction history...';
      if (current?.status === 'error') onRetry = () => setRetry(value => value + 1);
    }
    if (target && history) model = buildAccountDetail(target.accountId, history, money => {
      const display = money.currency === preferences.mainCode ? preferences.mainDisplay : subCurrencyDisplay(preferences, money.currency);
      return formatExactAccountAmount(money, { position: display.position, grouping: resolveNumberGrouping(money.currency, display.grouping), symbol: currencyInfo(money.currency).symbol });
    });
  } catch {
    model = null; message = 'Transaction history could not be verified.';
    if (target?.source === 'saved' && rootStatus === 'ready') onRetry = () => setRetry(value => value + 1);
  }
  if (synthetic) message = 'Synthetic test storage only. ' + message;
  return { model, message, onRetry, onBack: () => { gate.current.open(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/account');
  }, () => {}); } };
}
