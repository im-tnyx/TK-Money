import { useCallback, useRef } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { formatSubCurrencySummary } from '../../shared/currency/currency-catalog';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { createSettingsNavigationGate } from './settings-navigation';

export function useMoreScreen() {
  const router = useRouter();
  const { tap } = useHapticFeedback();
  const { preferences, isReady, hasReadError } = useCurrencyPreferences();
  const navigationGate = useRef(createSettingsNavigationGate());

  useFocusEffect(useCallback(() => { navigationGate.current.reset(); }, []));

  return {
    onOpenAccountGroups: () => { navigationGate.current.open(() => router.push('/(tabs)/more/account-groups'), tap); },
    onOpenManageAccounts: () => { navigationGate.current.open(() => router.push('/(tabs)/more/manage-accounts'), tap); },
    onOpenSettings: () => { navigationGate.current.open(() => router.push('/(tabs)/more/settings'), tap); },
    onOpenMainCurrency: () => { navigationGate.current.open(() => router.push('/(tabs)/more/currency-main'), tap); },
    onOpenSubCurrency: () => { navigationGate.current.open(() => router.push('/(tabs)/more/currency-sub'), tap); },
    mainCurrencyValue: hasReadError ? 'Unavailable' : isReady ? preferences.mainCode : 'Loading…',
    subCurrencyValue: hasReadError ? 'Unavailable' : isReady ? formatSubCurrencySummary(preferences.subCodes) : 'Loading…',
  };
}
