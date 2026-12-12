import type { BackupFileInfo } from './artifacts';
import type { BackupPayload } from './container';
import { requireBackupPassword } from './container';
export type BackupReceipt = Readonly<{ id: string; createdAt: string; bytes: number; digest: string }>;
export type BackupStatus = Readonly<{ busy: boolean; phase: string; error: string | null;
  receipt: BackupReceipt | null; history: readonly BackupFileInfo[]; storage: Readonly<{ schemaVersion: number; accountCount: number; databaseBytes: number }> | null }>;
export function createBackupSession(ports: {
  capture(): Promise<BackupPayload>;
  create(capture: () => Promise<BackupPayload>, password: string, progress: (phase: string) => void): Promise<BackupReceipt>;
  history(): Promise<readonly BackupFileInfo[]>;
}) {
  let state: BackupStatus = Object.freeze({ busy: false, phase: 'No backup verified in this session.', error: null, receipt: null, history: [], storage: null });
  const listeners = new Set<() => void>();
  function update(patch: Partial<BackupStatus>) {
    state = Object.freeze({ ...state, ...patch });
    for (const listener of [...listeners]) { try { listener(); } catch { /* observer isolation */ } }
  }
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async inspect() {
      if (state.busy) return;
      update({ busy: true, error: null });
      try {
        const captured = await ports.capture();
        const history = await ports.history();
        update({ storage: { schemaVersion: captured.database.schemaVersion, accountCount: captured.database.accountCount,
          databaseBytes: captured.database.databaseBytes }, history, receipt: null, phase: 'Saved backups have not been rechecked.' });
      } catch { update({ storage: null, receipt: null, error: 'Storage or backup files unavailable. Resolve Account recovery or fully restart, then retry.' }); }
      finally { update({ busy: false }); }
    },
    async create(password: string, confirmation: string) {
      if (state.busy) return false;
      try { requireBackupPassword(password); if (password !== confirmation) throw new Error('Passwords do not match.'); }
      catch (error) { update({ error: error instanceof Error ? error.message : 'Invalid password' }); return false; }
      update({ busy: true, error: null, receipt: null });
      try {
        const receipt = await ports.create(ports.capture, password, phase => update({ phase }));
        // History metadata cannot invalidate an independently verified saved file.
        update({ receipt, phase: 'Backup verified at creation. Restore is not available.' });
        try { update({ history: await ports.history() }); } catch { update({ error: 'Backup verified at creation; history could not be refreshed.' }); }
        return true;
      } catch {
        update({ receipt: null, phase: 'Backup not confirmed.', error: 'Backup could not be verified. Existing backups and financial data are preserved. An incomplete or unverified file may remain. Retry inspection before creating another backup.' });
        return false;
      } finally { update({ busy: false }); }
    },
  });
}
