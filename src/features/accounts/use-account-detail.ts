import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSyntheticAccountsRoot } from '../../platform/accounts/accounts-provider';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { buildAccountDetail, parseAccountDetailTarget, type AccountDetailModel } from './account-detail-model';
import { formatAccountAmount } from './account-overview';
import { sampleAccountHistory } from './account-overview-preview';
import { BANK_MODE_TYPES } from './bank-payment-mode-draft';
import type { AccountHistory, SharedAccountHistory } from './application/account-history';

type ReadState = Readonly<{ accountId: string; retry: number; revision: number; status: 'loading' | 'missing' | 'error' | 'ready'; history: SharedAccountHistory | null }>;

export function useAccountDetail() {
  const { accountId: idParam, source: sourceParam } = useLocalSearchParams();
  const target = parseAccountDetailTarget(idParam, sourceParam);
  const accountId = target?.accountId;
  const source = target?.source;
  const router = useRouter();
  const gate = useRef(createSettingsNavigationGate());
  const { root, snapshot, synthetic } = useSyntheticAccountsRoot();
  const readHistory = root?.readHistory;
  const { preferences } = useCurrencyPreferences();
  const [read, setRead] = useState<ReadState | null>(null);
  const [retry, setRetry] = useState(0);
  const rootStatus = !snapshot ? 'blocked' : snapshot.status === 'shared'
    ? snapshot.value.status === 'ready' && !snapshot.value.recovery ? 'ready' : 'recovering' : snapshot.status;
  const revision = snapshot?.status === 'shared' ? snapshot.value.revision : -1;
  useFocusEffect(useCallback(() => { gate.current.reset(); }, []));
  useFocusEffect(useCallback(() => {
    if (!accountId || source !== 'saved' || rootStatus !== 'ready' || !readHistory) return;
    let active = true;
    setRead({ accountId, retry, revision, status: 'loading', history: null });
    void readHistory(accountId).then(history => {
      if (active) setRead({ accountId, retry, revision, status: history ? 'ready' : 'missing', history });
    }, () => {
      if (active) setRead({ accountId, retry, revision, status: 'error', history: null });
    });
    return () => { active = false; };
  }, [accountId, source, rootStatus, readHistory, retry, revision]));

  // Reject stale results for a different account or retry, even before the next effect runs.
  const current = read?.accountId === accountId && read?.retry === retry && read.revision === revision ? read : null;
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
    if (target && history) model = buildAccountDetail(target.accountId, history, money => formatAccountAmount(money, preferences));
  } catch {
    model = null; message = 'Transaction history could not be verified.';
    if (target?.source === 'saved' && rootStatus === 'ready') onRetry = () => setRetry(value => value + 1);
  }
  const paymentModes = model && target?.source === 'saved' && rootStatus === 'ready' && current?.history?.account.type === 'bank'
    ? current.history.paymentModes.map(mode => ({ id: mode.id, name: mode.name, label: BANK_MODE_TYPES.find(choice => choice.kind === mode.kind)!.label })) : null;
  if (synthetic) message = 'Synthetic test storage only. ' + message;
  return { model, paymentModes, message, onRetry, onBack: () => { gate.current.open(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/account');
  }, () => {}); } };
}
