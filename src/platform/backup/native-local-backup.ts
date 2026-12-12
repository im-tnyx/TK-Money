import { makeBackupPayload } from '../../data/backup/container';
import { createBackupArtifacts } from '../../data/backup/artifacts';
import { createBackupSession } from '../../data/backup/session';
import { withBackupPreferences } from '../../data/backup/preference-snapshot';
import type { DatabaseSnapshot } from '../../data/backup/snapshot';
import { openLocalBackupFiles } from './local-backup-files';
import type { V10RuntimeAdmission } from '../accounts/v10-runtime-admission';
type Owner = Readonly<{ captureBackup<T>(work: (capture: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T> }>;
const key = Symbol.for('tk-money.local-backup.sessions-v1');
const runtime = globalThis as typeof globalThis & { [key]?: WeakMap<Owner, ReturnType<typeof createBackupSession>> };
if (!runtime[key]) Object.defineProperty(runtime, key, { value: new WeakMap(), configurable: false, writable: false });
/** Same canonical owner across remounts/Fast Refresh; no native import on construction. */
export function getLocalBackupSession(owner: Owner, admission: V10RuntimeAdmission) {
  const existing = runtime[key]!.get(owner);
  if (existing) return existing;
  let artifacts: Promise<ReturnType<typeof createBackupArtifacts>> | undefined;
  const files = () => artifacts ??= openLocalBackupFiles(admission).then(files => createBackupArtifacts(files, async size => {
    const { getRandomBytesAsync } = await import('expo-crypto');
    // Async native implementation has no Math.random development fallback.
    return getRandomBytesAsync(size);
  })).catch(error => { artifacts = undefined; throw error; });
  const session = createBackupSession({
    capture: () => owner.captureBackup(capture => withBackupPreferences(async preferences => makeBackupPayload(await capture(), preferences, new Date().toISOString()))),
    create: async (capture, password, progress) => (await files()).create(capture, password, progress),
    history: async () => (await files()).history(),
  });
  runtime[key]!.set(owner, session);
  return session;
}
