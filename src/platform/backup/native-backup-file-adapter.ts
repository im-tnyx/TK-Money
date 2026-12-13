import type { File } from 'expo-file-system';
import type { BackupFiles, BackupFileInfo } from '../../data/backup/artifacts';
import { MAX_CONTAINER_BYTES } from '../../data/backup/container';

/** SDK 58.0.18 signatures, without loading native modules in host fixtures.
 * The actual platform owner binds these operations only after verifying scope. */
export type NativeBackupFile = Pick<File, 'name' | 'exists' | 'size' | 'create' | 'write' | 'text'>;
export type NativeBackupFileOperations = Readonly<{
  file(name: string): NativeBackupFile;
  entries(): readonly NativeBackupFile[];
  move(source: string, target: string, options: Parameters<File['move']>[1]): ReturnType<File['move']>;
}>;
export function createNativeBackupFileAdapter(native: NativeBackupFileOperations, maximumBytes = MAX_CONTAINER_BYTES): BackupFiles {
  const name = (id: string, temporary = false) => {
    if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid backup identity');
    return id + (temporary ? '.incomplete' : '.tkmoneybackup');
  };
  const checked = (entry: NativeBackupFile) => {
    if (!entry.exists || !Number.isSafeInteger(entry.size) || entry.size < 0 || entry.size > maximumBytes) throw new Error('Backup size unavailable or too large');
    return entry.size;
  };
  return Object.freeze({
    async list() {
      const result: BackupFileInfo[] = [];
      for (const entry of native.entries()) {
        const match = /^([a-f0-9]{32})\.(tkmoneybackup|incomplete)$/.exec(entry.name);
        if (!match) continue;
        result.push({ id: entry.name, bytes: checked(entry), status: match[2] === 'incomplete' ? 'incomplete' : 'not-rechecked' });
      }
      return result.sort((a, b) => a.id.localeCompare(b.id));
    },
    async create(id, content) {
      if (content.length > maximumBytes || native.file(name(id)).exists) throw new Error('Backup file unavailable');
      const temporary = native.file(name(id, true));
      temporary.create({ overwrite: false }); // Synchronous in the pinned SDK; throws are propagated.
      await temporary.write(content); // Promise<void>; verification must not race this write.
    },
    async finalize(id) {
      const source = name(id, true), target = name(id);
      if (native.file(target).exists) throw new Error('Backup already exists');
      await native.move(source, target, { overwrite: false }); // Exactly once, including uncertain rejection.
    },
    async read(id, stage) {
      const target = native.file(name(id, stage === 'incomplete'));
      checked(target); // Synchronous existence/size getters, after awaited write/move.
      return await target.text(); // Promise<string>; read failures reach session error handling.
    },
  });
}
