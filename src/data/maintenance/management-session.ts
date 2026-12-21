import { backupDigest, inspectBackupEncryption, openBackup, type BackupPayload } from '../backup/container';
import { publicFinancialRecords, type FinancialRecord } from '../records/mapping';
import { encodeRecords, type RecordFileFormat } from '../records/formats';
import { ImportPlanChangedError, planCashImport } from '../records/import-plan';
import type { BackupFileInfo } from '../backup/artifacts';
import { createImportSample } from '../records/import-sample';
import { nativeMaintenanceUnavailable } from './availability';
import type { MaintenanceKind } from './preference-policy';
import { projectStorageReport, type StorageReport } from './storage-report';
export type { StorageReport } from './storage-report';
export type RestoreCandidate = Readonly<{ artifactId: string; digest: string; encryption: 'on'; bytes: number }>;
export type RestorePreview = Readonly<{ artifactId: string; digest: string; createdAt: string; schemaVersion: 11; accountCount: number; recordCount: number; bytes: number }>;
export type ImportPreview = Readonly<{ accounts: number; duplicates: number; items: readonly { name: string; currency: string; amount: string }[]; format: RecordFileFormat }>;
export type ManagementState = Readonly<{ storageReport?: StorageReport | null; restoreInventory?: readonly BackupFileInfo[] | null; verifiedArtifacts?: Readonly<Record<string, RestorePreview>>; importPreview?: ImportPreview | null; busy: boolean; phase: string; error: string | null; preview: RestorePreview | null; maintenanceUnavailable: string }>;
export function maintenanceDisclosure(kind: MaintenanceKind): string {
  const deleted = 'Replaces all six Account Groups’ accounts, transactions, ledger history, archived financial records, metadata and Payment Reminders. Existing encrypted backup files, installation, Expo identity, OS permissions and unrelated data remain.';
  if (kind === 'restore') return deleted + ' All seven preferences are replaced with the verified backup values. Replacement cannot be undone without another valid backup.';
  return deleted + (kind === 'reset-financial'
    ? ' All seven application preferences, automatic backup settings, authorized cloud connections and existing cloud backups, including Main/Sub Currencies, display formats and custom Account Groups, remain exactly as stored. One zero-balance Default Cash account uses the verified Main Currency.'
    : ' Automatic backup turns Off. Cloud integrations must be disconnected safely without deleting backups or their recovery mechanism. All seven application preferences return to canonical defaults: INR, no Sub Currencies, System theme/font, Solid surface, Green accent, haptics On, no custom groups. Six built-in group definitions remain. One zero-balance Default Cash account is provisioned.') +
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
  saveFile?(content: Uint8Array, extension: string): Promise<Uint8Array>;
  listFiles?(): Promise<readonly { bytes: number; status: string }[]>;
  listLocalBackups?(): Promise<readonly BackupFileInfo[]>;
  pickBackup?(): Promise<string>;
  pickImport?(): Promise<{ bytes: Uint8Array; format: RecordFileFormat }>;
  importRecords?(records: FinancialRecord[], expectedFingerprint: string): Promise<{ created: number; duplicates: number }>;
}) {
  let state: ManagementState = Object.freeze({ busy: false, phase: 'No restore preview verified.', error: null, preview: null,
    maintenanceUnavailable: nativeMaintenanceUnavailable() });
  let pendingImport: { records: FinancialRecord[]; fingerprint: string } | null = null; let generation = 0;
  const listeners = new Set<() => void>();
  const update = (patch: Partial<ManagementState>) => { state = Object.freeze({ ...state, ...patch }); for (const fn of [...listeners]) { try { fn(); } catch { /* observer isolation */ } } };
  const admit = () => { if (ports.unavailableReason()) throw new Error('Account storage unavailable'); };
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    clearPreview() { generation++; pendingImport = null; update({ preview: null, importPreview: null, restoreInventory: undefined, error: null }); },
    async inspectStorage() {
      if (state.busy) return; update({ busy: true, storageReport: null });
      try { admit(); const payload = await ports.capture(); let files: readonly { bytes: number; status: string }[] | null = null;
        try { files = ports.listFiles ? await ports.listFiles() : null; } catch { /* Unmeasured category, never substitute zero. */ }
        update({ storageReport: projectStorageReport(payload.database, files) });
      } catch { update({ storageReport: null }); } finally { update({ busy: false }); }
    },
    async inspectLocalBackups() {
      if (state.busy) return;
      const issued = generation;
      update({ busy: true, restoreInventory: undefined, error: null, phase: 'Checking local backups…' });
      try {
        admit(); if (!ports.listLocalBackups) throw Error('Backup inventory unavailable');
        const files = await ports.listLocalBackups(); admit();
        if (issued === generation) update({ restoreInventory: files.filter(file => file.status === 'not-rechecked' && /^[a-f0-9]{32}\.tkmoneybackup$/.test(file.id)), phase: 'Local backup inventory observed.' });
      } catch {
        if (issued === generation) update({ restoreInventory: null, error: 'Could not read local backups. Retry Local Storage or choose a backup file.' });
      } finally { update({ busy: false }); }
    },
    async pickBackup(): Promise<string | null> {
      if (state.busy) return null;
      const issued = generation;
      update({ busy: true, error: null, phase: 'Choose an encrypted backup file…' });
      try {
        admit(); if (!ports.pickBackup) throw Error('Backup selection unavailable');
        const id = await ports.pickBackup(); admit();
        return issued === generation ? id : null;
      } catch (error) {
        if (issued === generation) {
          if (error instanceof Error && error.message === 'File selection cancelled') update({ phase: 'File selection cancelled.', error: null });
          else update({ phase: 'Backup selection failed.', error: 'Could not open the selected backup. Check its format, size and file permissions, then try again.' });
        }
        return null;
      } finally { update({ busy: false }); }
    },
    async inspectRestore(id: string): Promise<RestoreCandidate | null> {
      if (state.busy) return null;
      const issued = generation;
      update({ busy: true, preview: null, error: null, phase: 'Checking backup format…' });
      try {
        admit(); if (!/^[a-f0-9]{32}$/.test(id)) throw Error('Invalid backup identity');
        const content = await ports.readArtifact(id);
        const encryption = inspectBackupEncryption(content);
        admit(); if (issued !== generation) return null;
        const candidate: RestoreCandidate = Object.freeze({ artifactId: id, digest: backupDigest(content), encryption, bytes: content.length });
        update({ phase: 'Backup format detected. Authentication required.' });
        return candidate;
      } catch {
        if (issued === generation) update({ phase: 'Backup format unavailable.', error: 'Could not read a supported backup file. Choose a valid TK Money backup. Active data is unchanged.' });
        return null;
      } finally { update({ busy: false }); }
    },
    async copyBackup(id: string, password: string) {
      if (state.busy || !ports.saveFile) return false; update({ busy: true, error: null, phase: 'Verifying encrypted backup before copying…' });
      try { admit(); const content = await ports.readArtifact(id), payload = await openBackup(content, password); await ports.validateImage(payload);
        update({ phase: 'Choose a destination for the encrypted backup copy…' });
        const written = await ports.saveFile(new TextEncoder().encode(content), 'tkmoneybackup');
        update({ phase: 'Verifying saved encrypted backup copy…' });
        const verified = await openBackup(new TextDecoder('utf-8', { fatal: true }).decode(written), password);
        if (JSON.stringify(verified) !== JSON.stringify(payload)) throw Error('Portable copy differs');
        update({ phase: 'Encrypted backup copy verified. Keep the password separately.' }); return true;
      } catch { update({ error: 'Backup copy not confirmed. Earlier backups are preserved. A partial encrypted copy may remain at the chosen destination.' }); return false; }
      finally { update({ busy: false }); }
    },
    async saveImportSample() {
      if (state.busy || !ports.saveFile) return false;
      const issued = generation;
      update({ busy: true, error: null, phase: 'Choose a folder for the sample CSV…' });
      try {
        admit();
        const bytes = createImportSample();
        const written = await ports.saveFile(bytes, 'csv');
        if (written.length !== bytes.length || written.some((value, i) => value !== bytes[i])) throw Error('Sample file not verified');
        if (issued !== generation) return false;
        update({ phase: 'Sample CSV saved. No financial data exported.' });
        return true;
      } catch {
        if (issued === generation) update({ phase: 'Sample not saved.', error: 'Sample download was cancelled or could not be verified. Financial records are unchanged.' });
        return false;
      } finally { update({ busy: false }); }
    },
    async prepareImport() {
      if (state.busy || !ports.pickImport) return false; const issued = generation; pendingImport = null; update({ busy: true, importPreview: null, error: null, phase: 'Choose a file to import…' });
      try { admit(); const file = await ports.pickImport();
        if (issued !== generation) return false;
        update({ phase: 'Validating selected file…' });
        const { parseRecords } = await import('../records/formats'); const records = parseRecords(file.bytes, file.format), source = await ports.capture();
        const plan = planCashImport(records, source.database, source.preferences, new Date().toISOString()); admit();
        if (issued !== generation) return false; pendingImport = { records, fingerprint: plan.fingerprint }; update({ importPreview: { accounts: plan.commands.length, duplicates: plan.duplicates, items: plan.commands.map(c => ({ name: c.name, currency: c.currency, amount: c.openingAmount })), format: file.format }, phase: 'Import preview verified. No records added yet.' }); return true;
      } catch (error) {
        if (issued === generation) {
          if (error instanceof Error && error.message === 'File selection cancelled') {
            update({ phase: 'File selection cancelled.', error: null });
          } else {
            update({ phase: 'Import preview not verified.', error: 'Import unavailable or file unsupported. Only TK Money v2 active Cash accounts with zero or single-opening history are supported, in enabled currencies. Check the format, size and account data; existing records are unchanged.' });
          }
        }
        return false;
      }
      finally { update({ busy: false }); }
    },
    async confirmImport(confirmed: boolean, expected: ImportPreview) {
      if (!confirmed || expected !== state.importPreview || state.busy || !pendingImport || !ports.importRecords) return false;
      const { records, fingerprint } = pendingImport; pendingImport = null; update({ busy: true, importPreview: null, error: null, phase: 'Importing verified accounts…' });
      try { admit(); const result = await ports.importRecords(records, fingerprint); update({ phase: 'Import verified: ' + result.created + ' accounts added; ' + result.duplicates + ' duplicates skipped.' }); return true; }
      catch (error) {
        if (error instanceof ImportPlanChangedError) update({ phase: 'Import preview changed.', error: 'The import preview is no longer current. Select the file again. No records were added.' });
        else update({ error: 'Import not fully confirmed. Some accounts may have been added. Check Account recovery before retrying; no automatic replay occurs.' });
        return false;
      }
      finally { update({ busy: false }); }
    },
    async previewRestore(id: string, password: string, expectedDigest?: string): Promise<boolean> {
      if (state.busy) return false;
      const issued = generation;
      update({ busy: true, preview: null, error: null, phase: 'Authenticating backup…' });
      try {
        admit(); if (!/^[a-f0-9]{32}$/.test(id)) throw new Error('Invalid backup identity');
        const content = await ports.readArtifact(id);
        if (expectedDigest !== undefined && backupDigest(content) !== expectedDigest) throw Error('Selected backup changed');
        const payload = await openBackup(content, password);
        update({ phase: 'Reconstructing and verifying isolated financial data…' });
        await ports.validateImage(payload); admit();
        if (issued !== generation) return false;
        const preview: RestorePreview = Object.freeze({ artifactId: id, digest: backupDigest(content), createdAt: payload.createdAt, schemaVersion: 11,
          accountCount: payload.database.accountCount, recordCount: payload.database.tables.reduce((n, t) => n + t.rows.length, 0), bytes: content.length });
        update({ preview, verifiedArtifacts: Object.fromEntries([...Object.entries(state.verifiedArtifacts ?? {}).filter(([key]) => key !== id).slice(-99), [id, preview]]),
          phase: 'Backup authenticated and financial reconstruction verified. Active data has not been replaced.' });
        return true;
      } catch { if (issued === generation) update({ preview: null, phase: 'Restore preview not verified.', error: 'Could not authenticate or validate this backup. Check the password and file, close Account editors and resolve recovery, then retry. Active financial data is unchanged.' }); return false; }
      finally { update({ busy: false }); }
    },
    async exportRecords(confirmed: boolean, format: RecordFileFormat = 'json'): Promise<boolean> {
      if (state.busy || !confirmed) return false;
      update({ busy: true, error: null, phase: 'Capturing consistent financial export…' });
      try {
        admit(); const payload = await ports.capture();
        const bytes = encodeRecords(publicFinancialRecords(payload), format);
        update({ phase: 'Choose an export folder. The file contains unencrypted financial records.' });
        if (ports.saveFile) await ports.saveFile(bytes, format);
        else { if (format !== 'json') throw Error('Format unavailable'); await ports.exportFile(new TextDecoder().decode(bytes)); }
        update({ phase: 'Export file written and read back successfully. This is not a restorable backup.' }); return true;
      } catch { update({ phase: 'Export not confirmed.', error: 'Export was cancelled or could not be verified. A partial unencrypted file may remain in the chosen folder. Previous files and financial data are preserved.' }); return false; }
      finally { update({ busy: false }); }
    },
  });
}
