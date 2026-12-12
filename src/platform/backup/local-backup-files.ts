import type { BackupFiles, BackupFileInfo } from '../../data/backup/artifacts';
import { MAX_CONTAINER_BYTES } from '../../data/backup/container';
import { isExpoGoScopedDatabaseDirectory, isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';

export function verifyBackupDirectory(admission: V10RuntimeAdmission, databaseDirectory: string, documentUri: string): void {
  if (!isIssuedV10RuntimeAdmission(admission)) throw new Error('Backup admission unavailable');
  if (!documentUri.startsWith('file:///') || /[?#]/.test(documentUri)) throw new Error('Private backup directory unavailable');
  const path = decodeURI(documentUri.slice('file://'.length)).replace(/\/$/, '');
  if (path + '/SQLite' !== databaseDirectory || path.includes('\\') || path.split('/').some(p => p === '..' || p === '.')) throw new Error('Backup scope mismatch');
  if (admission.scopeKey !== null && !isExpoGoScopedDatabaseDirectory(admission.platform, admission.scopeKey, databaseDirectory)) throw new Error('Backup experience mismatch');
}
/** Lazy native capability. Cannot choose a location supplied by a screen. */
export async function openLocalBackupFiles(admission: V10RuntimeAdmission): Promise<BackupFiles> {
  const { default: Constants } = await import('expo-constants');
  if (Constants.executionEnvironment === 'storeClient' && admission.scopeKey === null) throw new Error('Expo Go backup scope unavailable');
  const { Directory, File, Paths } = await import('expo-file-system');
  const { defaultDatabaseDirectory } = await import('expo-sqlite');
  verifyBackupDirectory(admission, defaultDatabaseDirectory, Paths.document.uri);
  const directory = new Directory(Paths.document, 'tk-money-local-backups-v1');
  const capabilityFile = new File(directory, 'capability-probe-not-created');
  for (const method of ['create', 'write', 'move', 'text'] as const) {
    if (typeof capabilityFile[method] !== 'function') throw new Error('Native backup file capability unavailable');
  }
  directory.create({ idempotent: true });
  const file = (id: string, temporary = false) => {
    if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid backup identity');
    return new File(directory, id + (temporary ? '.incomplete' : '.tkmoneybackup'));
  };
  const checked = (entry: InstanceType<typeof File>) => {
    if (!entry.exists || !Number.isSafeInteger(entry.size) || entry.size < 0 || entry.size > MAX_CONTAINER_BYTES) throw new Error('Backup size unavailable or too large');
    return entry.size;
  };
  return Object.freeze({
    async list() {
      const result: BackupFileInfo[] = [];
      for (const entry of directory.list()) {
        const match = /^([a-f0-9]{32})\.(tkmoneybackup|incomplete)$/.exec(entry.name);
        if (!match || !(entry instanceof File)) continue;
        result.push({ id: entry.name, bytes: checked(entry), status: match[2] === 'incomplete' ? 'incomplete' : 'not-rechecked' });
      }
      return result.sort((a, b) => a.id.localeCompare(b.id));
    },
    async create(id, content) {
      if (content.length > MAX_CONTAINER_BYTES || file(id).exists) throw new Error('Backup file unavailable');
      const temporary = file(id, true);
      temporary.create({ overwrite: false });
      temporary.write(content);
    },
    async finalize(id) {
      const temporary = file(id, true), target = file(id);
      if (target.exists) throw new Error('Backup already exists');
      temporary.move(target, { overwrite: false });
    },
    async read(id, stage) { const target = file(id, stage === 'incomplete'); checked(target); return target.text(); },
  });
}
