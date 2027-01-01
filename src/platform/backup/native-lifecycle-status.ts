import { AUTOMATIC_BACKUP_KEY, parseAutomaticSettings } from '../../data/automatic-backup/policy';
import { unknownBackupStatus, type BackupLifecycleObservation } from '../../data/maintenance/backup-lifecycle-status';
import { createBackupOwnerLifecycle } from '../../data/backup/owner-lifecycle';
import { preferenceAdmission } from '../../data/preferences/preference-admission';
type InventoryDirectory = { exists: boolean; list(): { name: string }[] };
type InventoryPorts = {
  storage: { getAllKeys(): Promise<readonly string[]>; getItem(key: string): Promise<string | null> };
  directory(...parts: (string | InventoryDirectory)[]): InventoryDirectory;
  document: InventoryDirectory;
  databaseDirectory: string;
  /** Evidence about custody on this installation only. A remote OAuth grant is not observed. */
  credentials(): string | undefined;
};
/** Android SQLite supplies an absolute path, whereas FileSystem requires a URI. */
export function sqliteInventoryUri(path: string): string {
  if (path.startsWith('/')) {
    if (path.includes('\\') || !path.endsWith('/SQLite') || path.split('/').some(part => part === '.' || part === '..')) throw new Error('Database scope unavailable');
    return 'file://' + path.split('/').map(part => encodeURIComponent(part)).join('/');
  }
  const uri = new URL(path);
  if (uri.protocol !== 'file:' || uri.host || uri.search || uri.hash || !uri.pathname.endsWith('/SQLite')) throw new Error('Database scope unavailable');
  return uri.href;
}
export async function readBackupOwnerInventory(ports: InventoryPorts): Promise<BackupLifecycleObservation> {
  try {
    const { storage } = ports;
    const credentials = ports.credentials();
    if (!['VERIFIED_ABSENT', 'VERIFIED_PRESENT'].includes(credentials ?? '')) return unknownBackupStatus();
    let retained = false;
    for (const name of ['tk-money-local-backups-v1', 'tk-money-backup-candidate-v2']) {
      const directory = ports.directory(ports.document, name);
      if (directory.exists && directory.list().length > 0) retained = true;
    }
    const databases = ports.directory(sqliteInventoryUri(ports.databaseDirectory));
    if (databases.exists && databases.list().some(entry => /^tk-money-backup-/.test(entry.name))) retained = true;
    const keys = await storage.getAllKeys();
    if (new Set(keys).size !== keys.length || keys.some(key => typeof key !== 'string' || key.length === 0)) return unknownBackupStatus();
    if (keys.some(key => /backup|custody|recovery|provider|cloud|oauth|credential|token|enroll/i.test(key) &&
      !['backup-lifecycle-provenance-v1', AUTOMATIC_BACKUP_KEY].includes(key))) retained = true;
    parseAutomaticSettings(await storage.getItem(AUTOMATIC_BACKUP_KEY));
    const present = credentials === 'VERIFIED_PRESENT' || retained;
    return { provider: credentials as 'VERIFIED_ABSENT' | 'VERIFIED_PRESENT',
      backupObligations: present ? 'VERIFIED_PRESENT' : 'VERIFIED_ABSENT',
      recoveryObligations: present ? 'UNKNOWN' : 'VERIFIED_ABSENT',
      pendingBackup: retained ? 'UNKNOWN' : 'VERIFIED_ABSENT', automaticBackup: 'VERIFIED_ABSENT' };
  } catch { return unknownBackupStatus(); }
}
async function inventory(): Promise<BackupLifecycleObservation> {
  try {
    const [{ default: storage }, { Directory, Paths }, { defaultDatabaseDirectory }, { requireOptionalNativeModule }] = await Promise.all([
      import('@react-native-async-storage/async-storage'), import('expo-file-system'), import('expo-sqlite'), import('expo')]);
    const native = requireOptionalNativeModule<{ backupCredentialPresence?(): string }>('TanikBackupGoogle');
    return readBackupOwnerInventory({ storage, document: Paths.document, databaseDirectory: defaultDatabaseDirectory,
      directory: (...parts) => new Directory(...parts as ConstructorParameters<typeof Directory>),
      credentials: () => native?.backupCredentialPresence?.() });
  } catch { return unknownBackupStatus(); }
}
export async function openNativeBackupOwnerLifecycle() {
  const { default: storage } = await import('@react-native-async-storage/async-storage');
  return createBackupOwnerLifecycle(storage, inventory);
}
export async function readNativeBackupLifecycleStatus(identity: { installationId: string; databaseId: string }) {
  return (await openNativeBackupOwnerLifecycle()).status(identity);
}
export async function invalidateNativeBackupLifecycle() {
  return preferenceAdmission.write(async () => (await openNativeBackupOwnerLifecycle()).invalidateBeforeEffect());
}
