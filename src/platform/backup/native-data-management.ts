import { pickPortableFile, readBoundedFile, savePortableFile } from './portable-files';
import type { FinancialRecord } from '../../data/records/mapping';
import { MAX_RECORD_BYTES } from '../../data/records/mapping';
import type { RecordFileFormat } from '../../data/records/formats';
import type { PreferenceSnapshot } from '../../data/backup/preference-keys';
import { MAX_CONTAINER_BYTES } from '../../data/backup/container';
import type { SqliteDriver } from '../../data/sqlite/database';
import type { DatabaseSnapshot } from '../../data/backup/snapshot';
import { makeBackupPayload } from '../../data/backup/container';
import { withBackupPreferences } from '../../data/backup/preference-snapshot';
import { validateRestoreImage } from '../../data/maintenance/financial-image';
import { createDataManagementSession } from '../../data/maintenance/management-session';
import { openLocalBackupFiles } from './local-backup-files';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';
type Owner = Readonly<{ captureBackup<T>(work: (capture: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T>; backupUnavailableReason(): string | null; importCashRecords(records: FinancialRecord[], preferences: PreferenceSnapshot, expectedFingerprint: string): Promise<{ created: number; duplicates: number }> }>;
const key = Symbol.for('tk-money.data-management.sessions-part1-v3');
const registry = globalThis as typeof globalThis & { [key]?: WeakMap<Owner, ReturnType<typeof restrictPartOneManagement>> };
if (!registry[key]) Object.defineProperty(registry, key, { value: new WeakMap(), writable: false, configurable: false });
/** Fixed memory-only scratch connection, NOT a second opener for the active DB.
 * The pinned SDK explicitly special-cases :memory: before path resolution. */
export async function openMemoryValidation(): Promise<SqliteDriver> {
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
  const external = new Map<string, Uint8Array>();
  const session = restrictPartOneManagement(createDataManagementSession({
    async pickBackup() {
      if (unavailableReason()) throw Error('Selection unavailable');
      const file = await pickPortableFile(); if (!file.name.endsWith('.tkmoneybackup')) throw Error('Unsupported backup');
      const bytes = await readBoundedFile(file, MAX_CONTAINER_BYTES);
      const { backupDigest } = await import('../../data/backup/container'); const id = backupDigest(new TextDecoder('utf-8', { fatal: true }).decode(bytes)).slice(0, 32);
      external.clear(); external.set(id, bytes); return id;
    },
    async pickImport() {
      if (unavailableReason()) throw Error('Import unavailable'); const file = await pickPortableFile();
      const format = file.name.split('.').pop()?.toLowerCase(); if (!['json', 'csv', 'xlsx'].includes(format ?? '')) throw Error('Unsupported import');
      return { bytes: await readBoundedFile(file, MAX_RECORD_BYTES), format: format as RecordFileFormat };
    },
    importRecords: (records, expectedFingerprint) => withBackupPreferences(preferences => owner.importCashRecords(records, preferences, expectedFingerprint)),
    saveFile: async (bytes, extension) => { if (unavailableReason()) throw Error('File unavailable'); return savePortableFile(bytes, extension); },
    unavailableReason,
    listLocalBackups: async () => (await openLocalBackupFiles(admission, { createDirectory: false })).list(),
    listFiles: async () => (await openLocalBackupFiles(admission, { createDirectory: false })).list(),
    readArtifact: async id => external.has(id) ? new TextDecoder('utf-8', { fatal: true }).decode(external.get(id)!) : (await openLocalBackupFiles(admission)).read(id, 'final'),
    validateImage: payload => validateRestoreImage(payload, openMemoryValidation),
    capture: () => owner.captureBackup(capture => withBackupPreferences(async preferences => makeBackupPayload(await capture(), preferences, new Date().toISOString()))),
    async exportFile() { throw Error('Use verified portable file capability'); },
  }));
  registry[key]!.set(owner, session); return session;
}

/** A single private memory DB retained across fresh-V10 and V11 validation.
 * Logical close relinquishes each borrower; dispose closes the native resource.
 * The active financial opener is never accepted here. */
export async function openResetTargetScratch(operationId: string) {
  if (!/^[a-f0-9]{32}$/.test(operationId)) throw new Error('Invalid scratch operation');
  return createResetTargetScratch(await openMemoryValidation());
}
export function createResetTargetScratch(driver: SqliteDriver) {
  let borrowed = false, disposed = false;
  return Object.freeze({
    async open(): Promise<SqliteDriver> {
      if (borrowed || disposed) throw new Error('Scratch unavailable');
      borrowed = true;
      const current = () => { if (!borrowed || disposed) throw new Error('Stale scratch'); };
      let closed = false;
      const check = () => { if (closed) throw new Error('Closed scratch'); current(); };
      return Object.freeze<SqliteDriver>({
        exec: sql => { check(); return driver.exec(sql); },
        first: (sql, params) => { check(); return driver.first(sql, params); },
        all: (sql, params) => { check(); return driver.all(sql, params); },
        run: (sql, params) => { check(); return driver.run(sql, params); },
        async close() { if (!closed) { closed = true; borrowed = false; } },
      });
    },
    async dispose() {
      if (disposed) return;
      if (borrowed) throw new Error('Scratch borrower still active');
      disposed = true;
      await driver.close();
    },
  });
}

/** Selected Part 1 boundary. Pure preview engines retain their synthetic tests;
 * the product session cannot invoke a deferred capability, even via stale UI. */
export function restrictPartOneManagement(session: ReturnType<typeof createDataManagementSession>): ReturnType<typeof createDataManagementSession> & { executionAvailable: boolean } {
  const blocked = async () => false;
  const noSelection = async () => null;
  return Object.freeze({ ...session, executionAvailable: false as boolean,
    inspectLocalBackups: async () => {}, pickBackup: noSelection, inspectRestore: noSelection,
    copyBackup: blocked, saveImportSample: blocked, prepareImport: blocked,
    confirmImport: blocked, previewRestore: blocked, exportRecords: blocked,
  });
}
