import { requireBackupDevelopment, type BackupDevelopmentAdmission } from '../../data/backup/development-admission';
import { MAX_V2_CONTAINER_BYTES } from '../../data/backup/v2-contract';
import type { BackupFiles } from '../../data/backup/artifacts';
import { createNativeBackupFileAdapter } from './native-backup-file-adapter';
import { isExpoGoScopedDatabaseDirectory, isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';

export function verifyBackupDirectory(admission: V10RuntimeAdmission, databaseDirectory: string, documentUri: string): void {
  if (!isIssuedV10RuntimeAdmission(admission)) throw new Error('Backup admission unavailable');
  if (!documentUri.startsWith('file:///') || /[?#]/.test(documentUri)) throw new Error('Private backup directory unavailable');
  const path = decodeURI(documentUri.slice('file://'.length)).replace(/\/$/, '');
  if (path + '/SQLite' !== databaseDirectory || path.includes('\\') || path.split('/').some(p => p === '..' || p === '.')) throw new Error('Backup scope mismatch');
  if (admission.scopeKey !== null && !isExpoGoScopedDatabaseDirectory(admission.platform, admission.scopeKey, databaseDirectory)) throw new Error('Backup experience mismatch');
}
/** Lazy native capability. Cannot choose a location supplied by a screen. */
export async function openLocalBackupFiles(admission: V10RuntimeAdmission, options: { createDirectory?: boolean; candidate?: BackupDevelopmentAdmission } = {}): Promise<BackupFiles> {
  if (options.candidate) requireBackupDevelopment(options.candidate);
  const { default: Constants } = await import('expo-constants');
  if (Constants.executionEnvironment === 'storeClient' && admission.scopeKey === null) throw new Error('Expo Go backup scope unavailable');
  const { Directory, File, Paths } = await import('expo-file-system');
  const { defaultDatabaseDirectory } = await import('expo-sqlite');
  verifyBackupDirectory(admission, defaultDatabaseDirectory, Paths.document.uri);
  const directory = new Directory(Paths.document, options.candidate ? 'tk-money-backup-candidate-v2' : 'tk-money-local-backups-v1');
  const capabilityFile = new File(directory, 'capability-probe-not-created');
  for (const method of ['create', 'write', 'move', 'text'] as const) {
    if (typeof capabilityFile[method] !== 'function') throw new Error('Native backup file capability unavailable');
  }
  if (options.createDirectory !== false) await (await import('./native-lifecycle-status')).invalidateNativeBackupLifecycle();
  if (options.createDirectory !== false) directory.create({ idempotent: true });
  return createNativeBackupFileAdapter({
    file: name => new File(directory, name),
    entries: () => directory.list().filter((entry): entry is InstanceType<typeof File> => entry instanceof File),
    async move(source, target, options) {
      await new File(directory, source).move(new File(directory, target), options);
    },
  }, options.candidate ? MAX_V2_CONTAINER_BYTES : undefined);
}
