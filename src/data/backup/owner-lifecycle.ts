import { BACKUP_LIFECYCLE_KEY, completeResetStatusEligible, reconcileBackupLifecycleStatus,
  unknownBackupStatus, type BackupLifecycleObservation } from '../maintenance/backup-lifecycle-status';
type Identity = { installationId: string; databaseId: string };
type Storage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<void> };
/** Existing Backup Owner's nonsecret genesis and irreversible invalidation.
 * Caller serializes with the existing preference/maintenance admission barrier. */
export function createBackupOwnerLifecycle(storage: Storage, inventory: () => Promise<BackupLifecycleObservation>) {
  async function status(identity: Identity) {
    try { return reconcileBackupLifecycleStatus(await storage.getItem(BACKUP_LIFECYCLE_KEY), identity, await inventory()); }
    catch { return unknownBackupStatus(); }
  }
  return Object.freeze({ status,
    async initializeFresh(identity: Identity, verifiedNewEnrollment: boolean) {
      if (!verifiedNewEnrollment || await storage.getItem(BACKUP_LIFECYCLE_KEY) !== null) return false;
      const raw = JSON.stringify({ version: 1, state: 'fresh-owned-empty',
        installationId: identity.installationId, databaseId: identity.databaseId });
      if (!completeResetStatusEligible(reconcileBackupLifecycleStatus(raw, identity, await inventory()))) return false;
      // No external operation may start between the observation and durable readback.
      await storage.setItem(BACKUP_LIFECYCLE_KEY, raw);
      if (await storage.getItem(BACKUP_LIFECYCLE_KEY) !== raw || !completeResetStatusEligible(await status(identity))) {
        throw new Error('Backup genesis persistence uncertain');
      }
      return true;
    },
    async invalidateBeforeEffect() {
      const raw = JSON.stringify({ version: 1, state: 'operation-started' });
      await storage.setItem(BACKUP_LIFECYCLE_KEY, raw);
      if (await storage.getItem(BACKUP_LIFECYCLE_KEY) !== raw) throw new Error('Backup lifecycle invalidation uncertain');
    },
  });
}
