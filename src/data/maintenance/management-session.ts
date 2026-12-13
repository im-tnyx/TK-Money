import { backupDigest, openBackup, type BackupPayload } from '../backup/container';
import { encodeFinancialExport } from '../backup/financial-export';
import { nativeMaintenanceUnavailable } from './availability';
import type { MaintenanceKind } from './preference-policy';
export type RestorePreview = Readonly<{ artifactId: string; digest: string; createdAt: string; schemaVersion: 11; accountCount: number; recordCount: number; bytes: number }>;
export type ManagementState = Readonly<{ busy: boolean; phase: string; error: string | null; preview: RestorePreview | null; maintenanceUnavailable: string }>;
export function maintenanceDisclosure(kind: MaintenanceKind): string {
  const deleted = 'Replaces all six Account Groups’ accounts, transactions, ledger history, archived financial records, metadata and Payment Reminders. Existing encrypted backup files, installation, Expo identity, OS permissions and unrelated data remain.';
  if (kind === 'restore') return deleted + ' All seven preferences are replaced with the verified backup values. Replacement cannot be undone without another valid backup.';
  return deleted + (kind === 'reset-financial'
    ? ' All seven application preferences, including Main/Sub Currencies, display formats and custom Account Groups, remain exactly as stored. One zero-balance Default Cash account uses the verified Main Currency.'
    : ' All seven application preferences return to canonical defaults: INR, no Sub Currencies, System theme/font, Solid surface, Green accent, haptics On, no custom groups. Six built-in group definitions remain. One zero-balance Default Cash account is provisioned.') +
    ' Deletion cannot be undone without a valid, restorable backup.';
}
/** Keeps only metadata in its public/retained state, never password/plaintext.
 * Native destructive capability is deliberately absent until blockers resolve. */
export function createDataManagementSession(ports: {
  unavailableReason(): string | null;
  readArtifact(id: string): Promise<string>;
  validateImage(payload: BackupPayload): Promise<void>;
  capture(): Promise<BackupPayload>;
  exportFile(content: string): Promise<void>;
}) {
  let state: ManagementState = Object.freeze({ busy: false, phase: 'No restore preview verified.', error: null, preview: null,
    maintenanceUnavailable: nativeMaintenanceUnavailable() });
  const listeners = new Set<() => void>();
  const update = (patch: Partial<ManagementState>) => { state = Object.freeze({ ...state, ...patch }); for (const fn of [...listeners]) { try { fn(); } catch { /* observer isolation */ } } };
  const admit = () => { if (ports.unavailableReason()) throw new Error('Account storage unavailable'); };
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    clearPreview() { if (!state.busy) update({ preview: null, error: null }); },
    async previewRestore(id: string, password: string): Promise<boolean> {
      if (state.busy) return false;
      update({ busy: true, preview: null, error: null, phase: 'Authenticating backup…' });
      try {
        admit(); if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid backup identity');
        const content = await ports.readArtifact(id);
        const payload = await openBackup(content, password);
        update({ phase: 'Reconstructing and verifying isolated V11 financial data…' });
        await ports.validateImage(payload); admit();
        update({ preview: Object.freeze({ artifactId: id, digest: backupDigest(content), createdAt: payload.createdAt, schemaVersion: 11,
          accountCount: payload.database.accountCount, recordCount: payload.database.tables.reduce((n, t) => n + t.rows.length, 0), bytes: content.length }),
          phase: 'Backup authenticated and financial reconstruction verified. Active data has not been replaced.' });
        return true;
      } catch { update({ preview: null, phase: 'Restore preview not verified.', error: 'Could not authenticate or validate this backup. Check the password and file, close Account editors and resolve recovery, then retry. Active financial data is unchanged.' }); return false; }
      finally { update({ busy: false }); }
    },
    async exportRecords(confirmed: boolean): Promise<boolean> {
      if (state.busy || !confirmed) return false;
      update({ busy: true, error: null, phase: 'Capturing consistent financial export…' });
      try {
        admit(); const payload = await ports.capture();
        const content = encodeFinancialExport(payload);
        update({ phase: 'Choose an export folder. The file contains unencrypted financial records.' });
        await ports.exportFile(content);
        update({ phase: 'Export file written and read back successfully. This is not a restorable backup.' }); return true;
      } catch { update({ phase: 'Export not confirmed.', error: 'Export was cancelled or could not be verified. A partial unencrypted file may remain in the chosen folder. Previous files and financial data are preserved.' }); return false; }
      finally { update({ busy: false }); }
    },
  });
}
