import { useState, useSyncExternalStore } from 'react';
import type { Money } from '../../domain/money/money';
import { useAccountsRoot } from '../../platform/accounts/accounts-provider';
import { currencyInfo } from '../../shared/currency/currency-catalog';
import { resolveNumberGrouping, subCurrencyDisplay } from '../../shared/currency/currency-preference';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { buildAccountOverview, formatExactAccountAmount, type AccountOverview } from './account-overview';
import { buildSampleAccountOverview } from './account-overview-preview';
import { useAccountEntryNavigation } from './use-account-entry-navigation';
import type { CashListSnapshot } from './groups/cash/cash-list-controller';

const subscribeUnavailable = () => () => {};
const unavailableSnapshot = (): CashListSnapshot | null => null;

export function useAccountTab() {
  const { onAdd, onOpenAccount } = useAccountEntryNavigation();
  const { snapshot, initialize } = useAccountsRoot();
  const { preferences } = useCurrencyPreferences();
  const list = snapshot.status === 'ready' ? snapshot.runtime.list : null;
  const current = useSyncExternalStore<CashListSnapshot | null>(list?.subscribe ?? subscribeUnavailable, list?.getSnapshot ?? unavailableSnapshot, list?.getSnapshot ?? unavailableSnapshot);
  const [showSample, setShowSample] = useState(false);
  const canPreview = __DEV__ && snapshot.status === 'blocked';
  const preview = canPreview && showSample;
  const model = current?.read.model;
  let overview: AccountOverview | null = null;
  let message = 'Account storage is not active. Saved balances are unavailable.';
  let onRefresh: (() => void) | undefined;
  if (snapshot.status === 'idle' || snapshot.status === 'error') {
    message = snapshot.status === 'error' ? 'Account storage could not be initialized.' : 'Account storage is ready to initialize.';
    onRefresh = () => { void initialize(); };
  } else if (snapshot.status === 'initializing' || current?.read.status === 'loading') {
    message = 'Loading accounts...';
  } else if (list && current) {
    onRefresh = current.busy ? undefined : () => { void list.refresh().catch(() => {}); };
    message = current.read.status === 'error' ? 'Balances are unavailable. Retry refresh.' : current.read.status === 'refreshing' ? 'Refreshing. Showing last verified Cash balances.' : 'Cash only. Other account groups are not connected.';
  }
  try {
    const rows = model && current?.read.status !== 'error' ? model.active : null;
    const format = (money: Money) => {
      const display = money.currency === preferences.mainCode ? preferences.mainDisplay : subCurrencyDisplay(preferences, money.currency);
      return formatExactAccountAmount(money, { position: display.position, grouping: resolveNumberGrouping(money.currency, display.grouping), symbol: currencyInfo(money.currency).symbol });
    };
    if (preview) {
      overview = buildSampleAccountOverview(preferences.mainCode, format);
      message = 'Sample accounts only. These are not saved financial records.';
    } else if (rows) overview = buildAccountOverview(rows, preferences.mainCode, format);
  } catch { overview = null; message = 'Account totals could not be verified.'; }
  return { onAdd, overview, message, preview, onRefresh, onOpenAccount: (accountId: string) => {
    if (overview?.groups.some(group => group.rows.some(row => row.id === accountId))) onOpenAccount({ accountId, source: preview ? 'sample' : 'saved' });
  }, onTogglePreview: canPreview ? () => setShowSample(value => !value) : undefined };
}
