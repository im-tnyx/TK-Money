/** Explicit synthetic-only capability. No production UI issues or imports this capability. */
export type BackupDevelopmentAdmission = Readonly<{ runtimeId: string; dataset: 'synthetic' }>;
const issued = new WeakSet<object>();
export function admitBackupDevelopment(input: { development: boolean; dataset: 'synthetic'; runtimeId: string }): BackupDevelopmentAdmission {
  if (input.development !== true || input.dataset !== 'synthetic' || !/^[a-f0-9]{32}$/.test(input.runtimeId))
    throw new Error('Backup development admission unavailable');
  const value = Object.freeze({ runtimeId: input.runtimeId, dataset: input.dataset });
  issued.add(value); return value;
}
export function requireBackupDevelopment(value: BackupDevelopmentAdmission): void {
  if (!issued.has(value)) throw new Error('Backup development admission unavailable');
}
