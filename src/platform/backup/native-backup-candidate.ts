import { createGoogleDriveBackupCandidate } from '../../data/backup/google-drive-candidate';
import type { DriveHttp } from './google-drive-http';
import { createGoogleDriveAuthorization } from '../../data/backup/google-drive-authorization';
import type { createGoogleDriveProvider } from '../../data/backup/google-drive-provider';
import type { CloudJournal } from '../../data/backup/cloud-coordinator';
import { openNativeEnrollmentHistory } from './native-enrollment-history';
import type { GenesisEvidence, RemoteEnrollmentEvidence } from '../../data/backup/enrollment-history';
import { admitBackupDevelopment, requireBackupDevelopment, type BackupDevelopmentAdmission } from '../../data/backup/development-admission';
import { createProtectedCustody, CustodyError } from '../../data/backup/protected-custody';
import { createDurableCloudJournal } from '../../data/backup/durable-cloud-journal';
import { createDevelopmentV2Artifacts, captureDevelopmentBackupPayload } from '../../data/backup/v2-artifacts';
import { withBackupPreferences } from '../../data/backup/preference-snapshot';
import type { DatabaseSnapshot } from '../../data/backup/snapshot';
import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';
import { openLocalBackupFiles, verifyBackupDirectory } from './local-backup-files';
import { createNativeProtectedStore } from './native-protected-store';
import { createNativeBackupMetadata } from './native-backup-metadata';
import { withNativeBackupKeys } from './native-backup-keys';

/** Explicit harness entry only. Never called by startup, the Backup UI, providers, or TaskManager. */
export async function openNativeBackupCandidate(input: {
  genesis?: { installation: GenesisEvidence['installation']; remoteInventory(): Promise<RemoteEnrollmentEvidence> };
  syntheticData: true; androidBackupExclusionVerified: boolean; admission: V10RuntimeAdmission;
  /** Optional private harness receipt. Never used by normal startup or product UI. */
  privateDiagnostic?: (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => void;
  owner: { captureBackup<T>(work: (capture: () => Promise<DatabaseSnapshot>) => Promise<T>): Promise<T>;
    backupUnavailableReason(): string | null };
}) {
  const diagnostic = (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => {
    try { input.privateDiagnostic?.(stage, outcome); } catch { /* Diagnostics cannot affect admission. */ }
  };
  let stage = 'candidate_runtime_imports', rejected = false;
  let importSubstage: string | undefined;
  const reached = (next: string) => { stage = next; rejected = false; diagnostic(stage, 'reached'); };
  const completed = () => diagnostic(stage, 'completed');
  const importReached = (next: string) => { importSubstage = next; diagnostic(next, 'reached'); };
  const importCompleted = () => { diagnostic(importSubstage!, 'completed'); importSubstage = undefined; };
  try {
  reached('candidate_runtime_imports');
  importReached('candidate_react_native_import');
  const reactNative = await import('react-native');
  importCompleted();
  importReached('candidate_react_native_exports');
  const { AppState, Platform } = reactNative;
  importCompleted();
  importReached('candidate_expo_constants_import');
  const expoConstants = await import('expo-constants');
  importCompleted();
  importReached('candidate_expo_constants_default');
  const { default: Constants } = expoConstants;
  importCompleted();
  completed();
  reached('candidate_admission');
  if (!__DEV__ || input.syntheticData !== true || !isIssuedV10RuntimeAdmission(input.admission) ||
    input.admission.kind !== 'development' || input.admission.platform !== Platform.OS || !['android', 'ios'].includes(Platform.OS) ||
    Constants.executionEnvironment === 'storeClient' ||
    Platform.OS === 'android' && input.androidBackupExclusionVerified !== true) {
    rejected = true; diagnostic(stage, 'rejected'); throw new CustodyError('unavailable');
  }
  completed();
  // Expo Go bundles remain compatible, but native custody acceptance requires an isolated authorized development binary.
  await (await import('./native-lifecycle-status')).invalidateNativeBackupLifecycle();
  reached('candidate_capability_imports');
  const secure = await import('expo-secure-store');
  const { getRandomBytesAsync } = await import('expo-crypto');
  const { openDatabaseAsync, defaultDatabaseDirectory } = await import('expo-sqlite');
  const { Paths } = await import('expo-file-system');
  completed();
  reached('candidate_backup_directory');
  verifyBackupDirectory(input.admission, defaultDatabaseDirectory, Paths.document.uri);
  completed();
  let closed = false;
  function assertWindow() {
    if (closed || AppState.currentState !== 'active') throw new CustodyError('locked');
    if (input.owner.backupUnavailableReason()) throw new CustodyError('unavailable');
  }
  reached('candidate_owner_window');
  assertWindow();
  completed();
  reached('candidate_runtime_random');
  const runtimeBytes = await getRandomBytesAsync(16);
  completed();
  let admission: BackupDevelopmentAdmission;
  reached('candidate_development_admission');
  try { admission = admitBackupDevelopment({ development: __DEV__, dataset: 'synthetic',
    runtimeId: Array.from(runtimeBytes, b => b.toString(16).padStart(2, '0')).join('') }); }
  finally { runtimeBytes.fill(0); }
  completed();
  // Separate files from the canonical financial DB. Cross-runtime SQL locks protect SecureStore's multi-record protocol.
  reached('candidate_lock_open');
  const lock = await openDatabaseAsync('tk-money-backup-custody-candidate-v1.db', { useNewConnection: true });
  completed();
  let metadata: Awaited<ReturnType<typeof openDatabaseAsync>> | undefined;
  try {
    reached('candidate_metadata_open');
    metadata = await openDatabaseAsync('tk-money-backup-journal-candidate-v1.db', { useNewConnection: true });
    completed();
    const journalDatabase = metadata;
    reached('candidate_lock_schema');
    await lock.execAsync('PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL; CREATE TABLE IF NOT EXISTS custody_lock (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL); INSERT OR IGNORE INTO custody_lock VALUES (1, 0)');
    completed();
    reached('candidate_metadata_port');
    const metadataPort = await createNativeBackupMetadata(metadata);
    completed();
    reached('candidate_enrollment_history');
    const history = await openNativeEnrollmentHistory(metadata, {
      installation: input.genesis?.installation ?? 'unknown',
      remoteInventory: input.genesis?.remoteInventory ?? (async () => ({ inventory: 'unavailable', isCurrent: () => false })),
      async localInventory() {
        try {
          const { Directory } = await import('expo-file-system');
          for (const name of ['tk-money-local-backups-v1', 'tk-money-backup-candidate-v2']) {
            const directory = new Directory(Paths.document, name);
            if (directory.exists && directory.list().length) return 'retained';
          }
          return 'verified-empty';
        } catch { return 'unavailable'; }
      },
    });
    completed();
    reached('candidate_protected_store');
    const store = createNativeProtectedStore(secure, { assertWindow, history,
      async exclusive<T>(work: () => Promise<T>) {
        let result: T;
        await lock.withExclusiveTransactionAsync(async transaction => {
          await transaction.execAsync('PRAGMA busy_timeout = 5000');
          const durability = await transaction.getFirstAsync<{ synchronous: number }>('PRAGMA synchronous');
          if (!durability || durability.synchronous < 2) throw new CustodyError('unavailable');
          await transaction.runAsync('UPDATE custody_lock SET revision = revision WHERE id = 1');
          assertWindow(); result = await work(); assertWindow();
        });
        return result!;
      },
    });
    completed();
    reached('candidate_custody');
    const custody = createProtectedCustody(admission, store, getRandomBytesAsync);
    completed();
    reached('candidate_local_files');
    const files = await openLocalBackupFiles(input.admission, { candidate: admission });
    completed();
    reached('candidate_artifacts_journal');
    const artifacts = createDevelopmentV2Artifacts(admission, files, work => withNativeBackupKeys(custody, assertWindow, roots => work(roots)), getRandomBytesAsync);
    const journal = createDurableCloudJournal(admission, metadataPort,
      work => withNativeBackupKeys(custody, assertWindow, (_roots, integrity) => work(integrity)));
    completed();
    async function createArtifact(operationId: string) {
      requireBackupDevelopment(admission); assertWindow();
      const payload = await captureDevelopmentBackupPayload(input.owner, withBackupPreferences, assertWindow, () => new Date().toISOString());
      return artifacts.create(operationId, async () => payload);
    }
    reached('candidate_subscription');
    const subscription = AppState.addEventListener('change', state => { if (state !== 'active') custody.invalidate(); });
    completed();
    async function createGoogleDriveCandidate(authorization: ReturnType<typeof createGoogleDriveAuthorization>, http: DriveHttp,
      provider?: (journal: CloudJournal) => ReturnType<typeof createGoogleDriveProvider>) {
      assertWindow(); const runtime = await journal.fenceRuntime();
      return createGoogleDriveBackupCandidate(admission, {
        platform: input.admission.platform, journal: runtime.journal, authorization, http, provider: provider?.(runtime.journal),
        createEncrypted: createArtifact, loadEncrypted: artifacts.load,
        recoverableCustody: async () => await custody.inspect() === 'ready', scheduledDue: async () => false,
        now: () => new Date().toISOString(),
        async operationId() {
          const bytes = await getRandomBytesAsync(16);
          try { if (bytes.length !== 16) throw new CustodyError('unavailable'); return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join(''); }
          finally { bytes.fill(0); }
        },
      });
    }
    const nativeGoogle = new Set<{ close(): void }>();
    let nativeGoogleOpening = false;
    reached('candidate_interface');
    const candidate = Object.freeze({ admission, custody, journal,
      createGoogleAuthorization(options: Parameters<typeof createGoogleDriveAuthorization>[2]) {
        assertWindow(); return createGoogleDriveAuthorization(admission, store, options);
      },
      async loadArtifact(artifactId: string) { assertWindow(); return artifacts.load(artifactId); },
      createArtifact,
      createGoogleDriveCandidate,
      async createNativeGoogleDrive() {
        let openingStage = 'native_google_window', openingRejected = false;
        const openingReached = (next: string) => { openingStage = next; openingRejected = false; diagnostic(next, 'reached'); };
        try {
        openingReached('native_google_window');
        assertWindow(); diagnostic(openingStage, 'completed');
        openingReached('native_google_guard');
        if (nativeGoogleOpening || nativeGoogle.size) {
          openingRejected = true; diagnostic(openingStage, 'rejected'); throw new CustodyError('unavailable');
        }
        diagnostic(openingStage, 'completed');
        nativeGoogleOpening = true;
        try {
          openingReached('native_google_module_import');
          const { openNativeGoogleDriveDevelopment } = await import('./native-google-development');
          diagnostic(openingStage, 'completed');
          openingReached('native_google_binding');
          const binding = await openNativeGoogleDriveDevelopment({ admission, assertWindow, createCloud: createGoogleDriveCandidate,
            createAuthorization: options => createGoogleDriveAuthorization(admission, store, options), privateDiagnostic: diagnostic });
          diagnostic(openingStage, 'completed');
          openingReached('native_google_recheck');
          try { assertWindow(); } catch (error) { binding.close(); throw error; }
          diagnostic(openingStage, 'completed');
          openingReached('native_google_register');
          nativeGoogle.add(binding); diagnostic(openingStage, 'completed'); return binding;
        } finally { nativeGoogleOpening = false; }
        } catch (error) { if (!openingRejected) diagnostic(openingStage, 'exception'); throw error; }
      },
      async close() { closed = true; for (const binding of nativeGoogle) binding.close(); nativeGoogle.clear(); custody.invalidate(); subscription.remove(); await Promise.allSettled([journalDatabase.closeAsync(), lock.closeAsync()]); },
    });
    completed();
    return candidate;
  } catch (error) { await Promise.allSettled([metadata?.closeAsync(), lock.closeAsync()]); throw error; }
  } catch (error) { if (importSubstage) diagnostic(importSubstage, 'exception'); if (!rejected) diagnostic(stage, 'exception'); throw error; }
}
