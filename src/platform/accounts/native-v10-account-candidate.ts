import { createSyntheticNativePaymentReminderScheduler } from '../reminders/native-payment-reminder-scheduler';
import { createDeviceReminderContextReader, readDeviceReminderNow } from '../reminders/device-reminder-context';
import { createReservedSyntheticConnectionOpener, getOrCreateSyntheticComposition,
  retireSyntheticV3ForRestart } from '../../data/sqlite/native-database';
import type { SqliteDriver } from '../../data/sqlite/database';
import { createIsolatedV10AccountComposition,
  createV11DevelopmentAccountComposition, V11_REMINDER_STARTUP_POLICY } from './isolated-account-upgrade-orchestrator';
import { withVerifiedInitialMainCurrency } from '../../data/preferences/currency-preference';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from './v10-runtime-admission';

// Retained-file candidate and V3 retirement are historical, unselected paths.
// Their versioned reserved capability is separate from the active fresh-file
// development owner below. Retiring V3 still requires a full process restart.
export const retireNativeV3ForRestart = retireSyntheticV3ForRestart;
export function getNativeV10AccountCandidate() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return getOrCreateSyntheticComposition('v10', () => {
    let open!: () => Promise<SqliteDriver>;
    const candidate = createIsolatedV10AccountComposition(() => open());
    open = createReservedSyntheticConnectionOpener(candidate, 'v10');
    return candidate;
  });
}

/** Sole owner selected by the native development AccountsProvider. It does not
 * use the retained V3/V10 migration capability. Construction is inert until application startup
 * initialization. The canonical registry rejects both retained modes, including
 * after a close. Switching from a previously selected V3 runtime requires a full restart. */
export function getNativeV10DevelopmentOwner(admission?: V10RuntimeAdmission) {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  if ((!dev && (!isIssuedV10RuntimeAdmission(admission) || admission.kind !== 'expo-go-preview')) ||
      (admission && !isIssuedV10RuntimeAdmission(admission))) throw new Error('Synthetic storage is development only');
  const owner = getOrCreateSyntheticComposition('v10-development', () => {
    let open!: () => Promise<SqliteDriver>;
    const candidate = createV11DevelopmentAccountComposition(() => open(), withVerifiedInitialMainCurrency, repository => {
      if (!admission) throw new Error('Reminder admission unavailable');
      return createSyntheticNativePaymentReminderScheduler(admission.platform,
        createDeviceReminderContextReader(repository.read, 3), readDeviceReminderNow, 60, admission);
    });
    open = createReservedSyntheticConnectionOpener(candidate, 'v10-development', admission);
    return candidate;
  });
  // A prior owner, including unbounded V11 reminders, can survive Fast Refresh.
  // Never expose or replace it under the bounded-reminder startup contract.
  if (owner.startupPolicy !== V11_REMINDER_STARTUP_POLICY) throw new Error('Fully restart the app for safe startup');
  return owner;
}
