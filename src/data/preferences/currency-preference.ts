import { preferenceAdmission } from './preference-admission';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createCurrencyReadinessLane } from '../../shared/currency/currency-readiness';
import type { CurrencyStore } from '../../shared/currency/currency-controller';

/** Non-sensitive display settings only. One complete record per committed update. */
export const CURRENCY_PREFERENCE_KEY = 'currency-preferences-v1';
// Retain the same preference lane across Fast Refresh while the process-owned
// SQLite bootstrap may still be in flight. This is coordination, never durable
// evidence of account provisioning or an installation identity.
const LANE_KEY = Symbol.for('tk-money.currency-preferences-v1.readiness-lane');
const lanes = globalThis as Record<symbol, ReturnType<typeof createCurrencyReadinessLane> | undefined>;
const lane = lanes[LANE_KEY] ??= createCurrencyReadinessLane({
  read: () => AsyncStorage.getItem(CURRENCY_PREFERENCE_KEY),
  write: raw => preferenceAdmission.write(() => AsyncStorage.setItem(CURRENCY_PREFERENCE_KEY, raw)),
});
export const currencyPreferenceStore: CurrencyStore = lane.store;

/** Hold the preference lane through a fresh financial bootstrap. A prior
 * committed change wins; a concurrent change waits until the account commits.
 * Existing V10 reopening never calls this. An unwritten recovered fallback is
 * not authority to make an account currency permanent. */
export const withVerifiedInitialMainCurrency = lane.withVerifiedInitialMainCurrency;
