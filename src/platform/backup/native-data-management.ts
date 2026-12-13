import type { SqliteDriver } from '../../data/sqlite/database';
import type { DatabaseSnapshot } from '../../data/backup/snapshot';
import { makeBackupPayload } from '../../data/backup/container';
import { withBackupPreferences } from '../../data/backup/preference-snapshot';
import { writeFinancialExport } from '../../data/backup/financial-export';
import { validateRestoreImage } from '../../data/maintenance/financial-image';
import { createDataManagementSession } from '../../data/maintenance/management-session';
import { openLocalBackupFiles } from './local-backup-files';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';
type Owner = Readonly<{ captureBackup<T>(work: (capture: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T>; backupUnavailableReason(): string | null }>;
const key = Symbol.for('tk-money.data-management.sessions-v1');
const registry = globalThis as typeof globalThis & { [key]?: WeakMap<Owner, ReturnType<typeof createDataManagementSession>> };
if (!registry[key]) Object.defineProperty(registry, key, { value: new WeakMap(), writable: false, configurable: false });
/** Fixed memory-only scratch connection, NOT a second opener for the active DB.
 * The pinned SDK explicitly special-cases :memory: before path resolution. */
async function openMemoryValidation(): Promise<SqliteDriver> {
  const { openDatabaseAsync } = await import('expo-sqlite');
  const db = await openDatabaseAsync(':memory:', { useNewConnection: true, enableChangeListener: false });
  if (db.databasePath !== ':memory:') { await db.closeAsync(); throw new Error('Isolated validation unavailable'); }
  return Object.freeze<SqliteDriver>({ exec: sql => db.execAsync(sql),
    first: (sql, params) => db.getFirstAsync(sql, [...params]), all: (sql, params) => db.getAllAsync(sql, [...params]),
    run: async (sql, params) => ({ changes: (await db.runAsync(sql, [...params])).changes }), close: () => db.closeAsync() });
}
export function getNativeDataManagement(owner: Owner, admission: V10RuntimeAdmission) {
  const existing = registry[key]!.get(owner); if (existing) return existing;
  const unavailableReason = () => !isIssuedV10RuntimeAdmission(admission) ? 'Fully restart for valid storage admission.' : owner.backupUnavailableReason();
  const session = createDataManagementSession({
    unavailableReason,
    readArtifact: async id => (await openLocalBackupFiles(admission)).read(id, 'final'),
    validateImage: payload => validateRestoreImage(payload, openMemoryValidation),
    capture: () => owner.captureBackup(capture => withBackupPreferences(async preferences => makeBackupPayload(await capture(), preferences, new Date().toISOString()))),
    async exportFile(content) {
      if (unavailableReason()) throw new Error('Export admission unavailable');
      const { Directory, File } = await import('expo-file-system');
      if (typeof Directory.pickDirectoryAsync !== 'function') throw new Error('Folder selection unavailable');
      const directory = await Directory.pickDirectoryAsync(); // Explicit OS-mediated user selection only.
      const { getRandomBytesAsync } = await import('expo-crypto');
      const bytes = await getRandomBytesAsync(16);
      if (!(bytes instanceof Uint8Array) || bytes.length !== 16) throw new Error('Secure identity unavailable');
      const id = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      const file = new File(directory, 'tk-money-records-v1-' + id + '.json');
      await writeFinancialExport(content, { create: () => file.create({ overwrite: false }),
        write: value => file.write(value), text: () => file.text() });
    },
  });
  registry[key]!.set(owner, session); return session;
}
