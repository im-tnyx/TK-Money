import AsyncStorage from '@react-native-async-storage/async-storage';
import { copyCurrencyPreferences } from '../../shared/currency/currency-preference';
import type { CurrencyStore } from '../../shared/currency/currency-controller';

/** Non-sensitive display settings only. One complete record per committed update. */
export const CURRENCY_PREFERENCE_KEY = 'currency-preferences-v1';
export const currencyPreferenceStore: CurrencyStore = {
  read: () => AsyncStorage.getItem(CURRENCY_PREFERENCE_KEY),
  write: (preferences) => AsyncStorage.setItem(CURRENCY_PREFERENCE_KEY, JSON.stringify(copyCurrencyPreferences(preferences))),
};
