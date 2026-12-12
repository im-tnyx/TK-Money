import { makeBackupPayload, verifyBackupCryptoCapabilities } from '../../data/backup/container';
import { createBackupArtifacts } from '../../data/backup/artifacts';
import { createBackupSession } from '../../data/backup/session';
import { withBackupPreferences } from '../../data/backup/preference-snapshot';
import type { DatabaseSnapshot } from '../../data/backup/snapshot';
import { openLocalBackupFiles } from './local-backup-files';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';
type Owner = Readonly<{
  captureBackup<T>(work: (capture: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T>;
  backupUnavailableReason(): string | null;
  subscribe(listener: () => void): () => void;
}>;
const key = Symbol.for('tk-money.local-backup.sessions-v2');
const runtime = globalThis as typeof globalThis & { [key]?: WeakMap<Owner, ReturnType<typeof createBackupSession>> };
if (!runtime[key]) Object.defineProperty(runtime, key, { value: new WeakMap(), configurable: false, writable: false });
/** Same canonical owner across remounts/Fast Refresh; no native import on construction. */
export function getLocalBackupSession(owner: Owner, admission: V10RuntimeAdmission) {
  const existing = runtime[key]!.get(owner);
  if (existing) return existing;
  const unavailableReason = () => !isIssuedV10RuntimeAdmission(admission)
    ? 'Backup admission invalid. Fully restart the app.' : owner.backupUnavailableReason();
  const random = async (size: number) => {
    const { getRandomBytesAsync } = await import('expo-crypto');
    // Async native implementation has no Math.random development fallback.
    return getRandomBytesAsync(size);
  };
  async function prepare() {
    const reason = unavailableReason(); if (reason) throw new Error(reason);
    await verifyBackupCryptoCapabilities(random);
    const files = await openLocalBackupFiles(admission);
    await files.list();
    return createBackupArtifacts(files, random);
  }
  const session = createBackupSession({
    unavailableReason,
    verifyCapabilities: async () => { await prepare(); },
    capture: () => owner.captureBackup(capture => withBackupPreferences(async preferences => makeBackupPayload(await capture(), preferences, new Date().toISOString()))),
    create: async (capture, password, progress) => (await prepare()).create(capture, password, progress),
    history: async () => (await openLocalBackupFiles(admission)).list(),
  });
  owner.subscribe(session.invalidateAdmission); // One listener per retained owner, never per screen mount.
  runtime[key]!.set(owner, session);
  return session;
}
