/** Nonsecret installation-local evidence. Missing or damaged evidence is never
 * upgraded to absence. This contract does not attest remote account inventory. */
export type NativeDisposition = 'VERIFIED_ABSENT' | 'VERIFIED_PRESENT' | 'UNKNOWN';
export type BackupLifecycleStatus = Readonly<Record<'provider' | 'backupObligations' |
  'recoveryObligations' | 'pendingBackup' | 'automaticBackup', NativeDisposition>>;
export const BACKUP_LIFECYCLE_KEY = 'backup-lifecycle-provenance-v1';
export const unknownBackupStatus = (): BackupLifecycleStatus => ({ provider: 'UNKNOWN', backupObligations: 'UNKNOWN',
  recoveryObligations: 'UNKNOWN', pendingBackup: 'UNKNOWN', automaticBackup: 'UNKNOWN' });
export type BackupLifecycleObservation = Readonly<{
  provider: NativeDisposition; backupObligations: NativeDisposition; recoveryObligations: NativeDisposition;
  pendingBackup: NativeDisposition; automaticBackup: NativeDisposition;
}>;
export function reconcileBackupLifecycleStatus(provenance: string | null, expected: { installationId: string; databaseId: string },
    observed: BackupLifecycleObservation): BackupLifecycleStatus {
  let bound = false;
  try {
    const value: unknown = provenance === null ? null : JSON.parse(provenance);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const p = value as Record<string, unknown>;
      bound = /^[a-f0-9]{32}$/.test(expected.installationId) && /^[a-f0-9]{32}$/.test(expected.databaseId) &&
        Object.keys(p).sort().join(',') === 'databaseId,installationId,state,version' && p.version === 1 &&
        p.state === 'fresh-owned-empty' && p.installationId === expected.installationId && p.databaseId === expected.databaseId;
    }
  } catch { /* Corrupt provenance remains unknown. */ }
  const result = unknownBackupStatus();
  return Object.fromEntries(Object.entries(result).map(([key]) => {
    const observation = observed[key as keyof BackupLifecycleObservation];
    return [key, observation === 'VERIFIED_PRESENT' ? observation : bound && observation === 'VERIFIED_ABSENT' ? observation : 'UNKNOWN'];
  })) as BackupLifecycleStatus;
}
export const completeResetStatusEligible = (status: BackupLifecycleStatus) =>
  Object.values(status).every(value => value === 'VERIFIED_ABSENT');
