import { createOwnedNotificationCleanup } from '../../data/maintenance/owned-notifications';
import { decodeExpoReminderInventory, type ExpoReminderApi } from './expo-payment-reminder-port';
import { openLocalExpoReminderApi, openVerifiedLocalExpoReminderApi } from './native-payment-reminder-scheduler';
import { readV13Identity } from '../../data/sqlite/maintenance-identity-v13';
import type { createV11DevelopmentAccountComposition } from '../accounts/isolated-account-upgrade-orchestrator';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';

/** Selected composition owns the claim and serialized database reader. The
 * caller cannot substitute a list of account IDs for native maintenance. */
export async function claimSelectedNativeNotificationMaintenance(
    owner: Pick<ReturnType<typeof createV11DevelopmentAccountComposition>, 'claimMaintenance'>,
    platform: 'android' | 'ios', api?: ExpoReminderApi, admission?: V10RuntimeAdmission) {
  if (!api && (!isIssuedV10RuntimeAdmission(admission) || admission.platform !== platform)) {
    throw new Error('Native maintenance admission unavailable');
  }
  const selectedApi = api ?? openVerifiedLocalExpoReminderApi(platform, admission);
  const claim = await owner.claimMaintenance();
  const identity = await claim.read(readV13Identity);
  if (!claim.isCurrent()) throw new Error('Maintenance owner changed');
  const cleanup = createNativeMaintenanceNotificationCleanup(identity.databaseId, platform,
    claim.readOwnedCreditCardIds, selectedApi);
  return Object.freeze({ claim, identity, cleanup });
}

/** Only tagged requests whose account ID the claimed financial owner verifies
 * can be cleaned. Unknown/malformed ownership blocks the whole operation. */
export function createNativeMaintenanceNotificationCleanup(scope: string, platform: 'android' | 'ios',
    readOwnedCreditCardIds: () => Promise<readonly string[]>, api: ExpoReminderApi = openLocalExpoReminderApi()) {
  const inventory = async () => {
    const accounts = await readOwnedCreditCardIds();
    if (!Array.isArray(accounts) || new Set(accounts).size !== accounts.length) throw new Error('Reminder owner unavailable');
    const known = new Set(accounts);
    const pending = decodeExpoReminderInventory(platform, await api.getAllScheduledNotificationsAsync());
    const owned = pending.filter(row => row.owner !== 'other').map(row => {
      if (!known.has(row.accountId)) throw new Error('Reminder ownership conflict');
      return { id: row.notificationId, scope, owner: 'tk-money-payment-reminder-v1' as const };
    });
    return { status: 'verified' as const, scope, owned };
  };
  return createOwnedNotificationCleanup(scope, {
    inventory,
    async cancel(id) {
      const before = await inventory();
      if (!before.owned.some(row => row.id === id)) throw new Error('Reminder ownership changed');
      await api.cancelScheduledNotificationAsync(id);
    },
  });
}
