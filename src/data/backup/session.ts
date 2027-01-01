import type { BackupFileInfo } from './artifacts';
import type { BackupPayload } from './container';
import { requireBackupPassword } from './container';
export type BackupReceipt = Readonly<{ id: string; createdAt: string; bytes: number; digest: string }>;
export type BackupAvailability = Readonly<{ status: 'unchecked' | 'checking' | 'ready' | 'unavailable'; message: string }>;
export type BackupStatus = Readonly<{ busy: boolean; phase: string; error: string | null; availability: BackupAvailability;
  receipt: BackupReceipt | null; history: readonly BackupFileInfo[]; storage: Readonly<{ schemaVersion: number; accountCount: number; databaseBytes: number; archivedCount?: number; transactionCount?: number }> | null }>;
const retryMessage = 'Storage or native filesystem/cryptographic capabilities could not be verified. Fully restart with a compatible Expo runtime, resolve Account recovery, then retry Storage information.';
export function createBackupSession(ports: {
  unavailableReason(): string | null;
  verifyCapabilities(): Promise<void>;
  capture(): Promise<BackupPayload>;
  create(capture: () => Promise<BackupPayload>, password: string, progress: (phase: string) => void): Promise<BackupReceipt>;
  history(): Promise<readonly BackupFileInfo[]>;
}) {
  let state: BackupStatus = Object.freeze({ busy: false, phase: 'No backup verified in this session.', error: null,
    availability: { status: 'unchecked' as const, message: 'Checking backup availability is required.' }, receipt: null, history: [], storage: null });
  const listeners = new Set<() => void>();
  function update(patch: Partial<BackupStatus>) {
    state = Object.freeze({ ...state, ...patch });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observer isolation */ } }
  }
  function requireAdmission() {
    const reason = ports.unavailableReason();
    if (reason) throw new Error(reason);
  }
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    /** The owner publishes financial/recovery changes independently of React rendering. */
    invalidateAdmission() {
      if (state.busy) return;
      const reason = ports.unavailableReason();
      if (reason) update({ availability: { status: 'unavailable', message: reason } });
      // Becoming idle does not manufacture readiness: explicit inspection must verify it again.
    },
    async inspect() {
      if (state.busy) return;
      update({ busy: true, error: null, receipt: null, availability: { status: 'checking', message: 'Verifying storage and backup capabilities…' } });
      try {
        requireAdmission();
        await ports.verifyCapabilities();
        const captured = await ports.capture();
        const history = await ports.history();
        requireAdmission();
        update({ storage: { schemaVersion: captured.database.schemaVersion, accountCount: captured.database.accountCount,
          databaseBytes: captured.database.databaseBytes, archivedCount: captured.database.tables.find(t => t.name === 'accounts')!.rows.filter(r => r[4].value === 'archived').length, transactionCount: captured.database.tables.find(t => t.name === 'ledger_events')!.rows.filter(r => r[1].value !== 'opening').length }, history, availability: { status: 'ready', message: 'Backup prerequisites verified. Rechecked when you create a backup.' },
          phase: 'Saved backups have not been rechecked.' });
      } catch { const message = ports.unavailableReason() ?? retryMessage;
        update({ storage: null, availability: { status: 'unavailable', message }, error: message }); }
      finally { update({ busy: false }); }
    },
    async create(password: string, confirmation: string) {
      if (state.busy) return false;
      if (state.availability.status !== 'ready' || ports.unavailableReason()) {
        const message = ports.unavailableReason() ?? 'Backup readiness expired. Retry Storage information before creating a backup.';
        update({ availability: { status: 'unavailable', message }, error: message }); return false;
      }
      try { requireBackupPassword(password); if (password !== confirmation) throw new Error('Passwords do not match.'); }
      catch (error) { update({ error: error instanceof Error ? error.message : 'Invalid password' }); return false; }
      update({ busy: true, error: null, receipt: null, availability: { status: 'checking', message: 'Rechecking backup prerequisites…' } });
      try {
        // Never trust earlier UI readiness or cached native bindings.
        requireAdmission(); await ports.verifyCapabilities(); requireAdmission();
        const receipt = await ports.create(async () => { requireAdmission(); return ports.capture(); }, password, phase => update({ phase }));
        update({ receipt, phase: 'Backup verified at creation. Restore is not available.' });
        const reason = ports.unavailableReason();
        update({ availability: reason ? { status: 'unavailable', message: reason } : { status: 'ready', message: 'Backup verified at creation. Prerequisites will be rechecked.' } });
        try { update({ history: await ports.history() }); } catch { update({ error: 'Backup verified at creation; history could not be refreshed.', availability: { status: 'unavailable', message: retryMessage } }); }
        return true;
      } catch {
        const message = ports.unavailableReason() ?? 'Backup availability must be rechecked after an unconfirmed attempt. Retry Storage information; fully restart if native operations remain unavailable.';
        update({ receipt: null, availability: { status: 'unavailable', message }, phase: 'Backup not confirmed.', error: 'Backup could not be verified. Existing backups and financial data are preserved. An incomplete or unverified file may remain. Retry Storage information before creating another backup.' });
        return false;
      } finally { update({ busy: false }); }
    },
  });
}
