import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { openNativeV10AccountEntry } from '../accounts/native-v10-account-navigation';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { formatSubCurrencySummary } from '../../shared/currency/currency-catalog';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from './settings-navigation';

export function useMoreScreen() {
  const router = useRouter(), navigation = useNavigation();
  const selection = useV10AccountsSelection();
  const { tap } = useHapticFeedback();
  const { preferences, isReady, hasReadError } = useCurrencyPreferences();
  const navigationGate = useRef(createSettingsNavigationGate());

  useFocusEffect(useCallback(() => { navigationGate.current.reset(); }, []));

  return {
    onOpenAccountGroups: () => { navigationGate.current.open(() => router.push('/(tabs)/more/account-groups'), tap); },
    onOpenManageAccounts: () => {
      if (!navigation.isFocused()) return;
      navigationGate.current.open(() => {
        const focused = () => navigation.isFocused();
        if (!focused()) return;
        if (selection.status === 'selected') {
          const adapter = selection.adapter;
          const entry = adapter.captureEntry(adapter.getSnapshot(), { kind: 'manage' }, focused);
          if (entry) { openNativeV10AccountEntry(adapter, entry, focused, router); return; }
        }
        // No verified entry: the native destination displays an unavailable
        // state with Back, not an alternate owner or writable list.
        router.push('/(tabs)/more/manage-accounts');
      }, tap);
    },
    onOpenDataBackup: () => { navigationGate.current.open(() => router.push('/(tabs)/more/data-backup'), tap); },
    onOpenSettings: () => { navigationGate.current.open(() => router.push('/(tabs)/more/settings'), tap); },
    onOpenMainCurrency: () => { navigationGate.current.open(() => router.push('/(tabs)/more/currency-main'), tap); },
    onOpenSubCurrency: () => { navigationGate.current.open(() => router.push('/(tabs)/more/currency-sub'), tap); },
    mainCurrencyValue: hasReadError ? 'Unavailable' : isReady ? preferences.mainCode : 'Loading…',
    subCurrencyValue: hasReadError ? 'Unavailable' : isReady ? formatSubCurrencySummary(preferences.subCodes) : 'Loading…',
  };
}
