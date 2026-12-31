import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { requireNativeModule } from 'expo';
import { resolveV10RuntimeAdmission } from '../../src/platform/accounts/v10-runtime-admission';
import { getNativeV10DevelopmentOwner } from '../../src/platform/accounts/native-v10-account-candidate';
import { getAccountStorageStartup } from '../../src/platform/accounts/account-storage-startup';
import { openGoogleDriveAcceptance } from '../../src/platform/backup/native-google-acceptance';
import { PrivateCredentialHost, claimPrivateCredentialOwner, confirmRecoveryCode, readExternalCredential } from './credential-host';

const MARKER = 'TK_DBR07C_PRIVATE_RUNNER_V1';
const APK = '7b1e59809e5cc638ddc91fb3da7996be5689092cd5c27603889f90fd66bb85be';
const CONTROLLER_STAGES = new Set([
  'controller_request', 'candidate_open', 'candidate_runtime_imports', 'candidate_admission',
  'candidate_react_native_import', 'candidate_react_native_exports',
  'candidate_expo_constants_import', 'candidate_expo_constants_default',
  'candidate_capability_imports', 'candidate_backup_directory', 'candidate_owner_window',
  'candidate_runtime_random', 'candidate_development_admission', 'candidate_lock_open',
  'candidate_metadata_open', 'candidate_lock_schema', 'candidate_metadata_port',
  'candidate_enrollment_history', 'candidate_protected_store', 'candidate_custody',
  'candidate_local_files', 'candidate_artifacts_journal', 'candidate_subscription', 'candidate_interface',
  'native_google_open', 'native_google_window', 'native_google_guard', 'native_google_module_import',
  'native_google_binding', 'native_google_recheck', 'native_google_register', 'candidate_cleanup',
  'google_sdk_binding', 'sdk_admission', 'sdk_runtime_imports', 'sdk_platform_gate',
  'sdk_module_import', 'sdk_module_resolve', 'sdk_capability_binding', 'sdk_appstate_subscription',
  'sdk_binding_admission', 'sdk_native_facts', 'sdk_native_methods', 'sdk_initial_epoch',
  'google_crypto_import', 'google_authorization', 'google_provider', 'google_interface',
]);
const CONTROLLER_OUTCOMES = new Set(['reached', 'completed', 'rejected', 'exception']);
type Request = { syntheticData: true; providerAcceptanceAuthorized: true; verifiedApkSha256: string;
  androidBackupExclusionVerified: true; installation: 'confirmed-new-synthetic' | 'reinstall-or-new-device' | 'unknown' };
function windowAdmission() {
  if (!__DEV__ || process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE !== '1' || Platform.OS !== 'android' ||
      Constants.executionEnvironment === 'storeClient' || AppState.currentState !== 'active') throw Error('DBR07C_UNAVAILABLE');
}
export function registerPrivateAcceptance() {
  if (!__DEV__ || process.env.EXPO_PUBLIC_TANIK_DBR07C_PRIVATE !== '1' || Platform.OS !== 'android' || Constants.executionEnvironment === 'storeClient') return;
  const target = globalThis as typeof globalThis & { __TK_DBR07C_PRIVATE__?: unknown; __TK_DBR07C_PRIVATE_HOST__?: unknown };
  // Full reload required. Never replace an existing session during Fast Refresh.
  if (Object.hasOwn(target, '__TK_DBR07C_PRIVATE__')) throw Error('DBR07C_RELOAD_REQUIRED');
  let opened = false;
  let importProbeUsed = false;
  Object.defineProperty(target, '__TK_DBR07C_PRIVATE_HOST__', { configurable: false, enumerable: false,
    writable: false, value: PrivateCredentialHost });
  Object.defineProperty(target, '__TK_DBR07C_PRIVATE__', { configurable: false, enumerable: false, writable: false,
    value: Object.freeze({ marker: MARKER, async probeRuntimeImports() {
      if (importProbeUsed) return 'DBR07C_IMPORT_PROBE_UNAVAILABLE';
      importProbeUsed = true;
      try { windowAdmission(); } catch { return 'DBR07C_IMPORT_PROBE_UNAVAILABLE'; }
      type ImportStage = 'react_native_import' | 'react_native_exports' | 'expo_constants_import' | 'expo_constants_default';
      const emit = (stage: ImportStage, outcome: 'reached' | 'completed' | 'exception') => {
        try { console.warn(`DBR07C_IMPORT_PROBE_STAGE=${stage}:${outcome}`); }
        catch { /* Diagnostic output cannot change the observed operation. */ }
      };
      let native: typeof import('react-native');
      emit('react_native_import', 'reached');
      try { native = await import('react-native'); }
      catch { emit('react_native_import', 'exception'); return 'DBR07C_IMPORT_PROBE_FAIL'; }
      emit('react_native_import', 'completed');
      emit('react_native_exports', 'reached');
      try { const { AppState, Platform } = native; void AppState; void Platform; }
      catch { emit('react_native_exports', 'exception'); return 'DBR07C_IMPORT_PROBE_FAIL'; }
      emit('react_native_exports', 'completed');
      let expo: typeof import('expo-constants');
      emit('expo_constants_import', 'reached');
      try { expo = await import('expo-constants'); }
      catch { emit('expo_constants_import', 'exception'); return 'DBR07C_IMPORT_PROBE_FAIL'; }
      emit('expo_constants_import', 'completed');
      emit('expo_constants_default', 'reached');
      try { const { default: Constants } = expo; void Constants; }
      catch { emit('expo_constants_default', 'exception'); return 'DBR07C_IMPORT_PROBE_FAIL'; }
      emit('expo_constants_default', 'completed');
      return 'DBR07C_IMPORT_PROBE_PASS';
    }, async open(request: Request) {
      windowAdmission();
      if (opened || request?.syntheticData !== true || request.providerAcceptanceAuthorized !== true ||
          request.verifiedApkSha256 !== APK || request.androidBackupExclusionVerified !== true ||
          !['confirmed-new-synthetic', 'reinstall-or-new-device', 'unknown'].includes(request.installation)) throw Error('DBR07C_ADMISSION_DENIED');
      opened = true;
      let stage: 'native_facts' | 'runtime_admission' | 'owner_acquire' | 'startup_snapshot' | 'controller_open' | 'lease_claim' = 'native_facts';
      let dispose: (() => Promise<void>) | undefined;
      let revoke: (() => void) | undefined;
      try {
        const facts = requireNativeModule<{ facts(): unknown }>('TanikBackupGoogle').facts() as Record<string, unknown> | null;
        if (!facts || facts.version !== 1 || facts.development !== true || facts.applicationId !== 'com.tanik' ||
            facts.platform !== 'android' || facts.nativeClientId !== '335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com' ||
            facts.audience !== '335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com') throw Error('DBR07C_BINARY_DENIED');
        stage = 'runtime_admission';
        const config = Constants.expoConfig;
        const admission = resolveV10RuntimeAdmission({ platform: Platform.OS, dev: __DEV__, executionEnvironment: Constants.executionEnvironment,
          appOwnership: Constants.appOwnership, expoVersion: Constants.expoVersion, manifestRuntimeVersion: Constants.manifest2?.runtimeVersion,
          owner: config?.owner, slug: config?.slug, projectId: config?.extra?.eas?.projectId,
          previewMarker: config?.extra?.syntheticV10Preview, scopeKey: Constants.manifest2?.extra?.scopeKey });
        if (!admission || admission.kind !== 'development') throw Error('DBR07C_RUNTIME_DENIED');
        stage = 'owner_acquire';
        const owner = getNativeV10DevelopmentOwner(admission);
        // Reuse UI-owned startup; do not initialize, seed or replace its database here.
        stage = 'startup_snapshot';
        const startup = getAccountStorageStartup(owner);
        if (startup.getSnapshot() !== 'settled' || owner.backupUnavailableReason()) throw Error('DBR07C_OWNER_NOT_READY');
        stage = 'controller_open';
        const controller = await openGoogleDriveAcceptance({ ...request, admission, owner,
          privateDiagnostic(stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') {
            if (!CONTROLLER_STAGES.has(stage) || !CONTROLLER_OUTCOMES.has(outcome)) return;
            try { console.warn(`DBR07C_CONTROLLER_STAGE=${stage}:${outcome}`); }
            catch { /* Diagnostic output cannot change admission. */ }
          } });
        let closing = false;
        let inFlight: Promise<void> | undefined;
        let disposal: Promise<void> | undefined;
        const disposeController = () => {
          closing = true;
          return disposal ??= (inFlight ?? Promise.resolve()).then(() => controller.close());
        };
        dispose = disposeController;
        stage = 'lease_claim';
        const lease = claimPrivateCredentialOwner(() =>
          startup.getSnapshot() === 'settled' && !owner.backupUnavailableReason(), listener => {
            const stopOwner = owner.subscribe(listener);
            try {
              const stopStartup = startup.subscribe(listener);
              return () => { try { stopOwner(); } finally { stopStartup(); } };
            } catch (error) { stopOwner(); throw error; }
          }, () => { void disposeController().catch(() => {}); });
        revoke = lease.revoke;
        windowAdmission();
        if (!lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
        async function step<T>(work: () => Promise<T>): Promise<T> {
          windowAdmission();
          if (inFlight || closing || !lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
          let settle!: () => void;
          inFlight = new Promise<void>(resolve => { settle = resolve; });
          try {
            const value = await work();
            windowAdmission();
            if (closing || !lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
            return value;
          } catch {
            lease.revoke();
            void disposeController().catch(() => {});
            throw Error('DBR07C_OPERATION_UNVERIFIED');
          } finally { inFlight = undefined; settle(); }
        }
        return Object.freeze({
          async connect() {
            windowAdmission();
            if (closing || !lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
            // External Android consent can pause the host and revoke its one-shot lease.
            throw Error('DBR07C_PRIVATE_CONSENT_UNAVAILABLE');
          },
          inventory: () => step(async () => ({ count: (await controller.inventory()).length })),
          enrollOff: (...arguments_: unknown[]) => {
            if (arguments_.length) throw Error('DBR07C_CREDENTIAL_INPUT_DENIED');
            return step(async () => {
              const began = performance.now();
              const value = await controller.enroll('off', async code => {
                const confirmed = await confirmRecoveryCode(code);
                if (!lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
                return confirmed;
              });
              return { ready: value.custody === 'ready', elapsedMs: performance.now() - began };
            });
          },
          manual: () => step(() => controller.manual()),
          reconcile: () => step(async () => { await controller.reconcile(); return { invoked: true }; }),
          localPayloadDigest: (artifactId: string, ...arguments_: unknown[]) => {
            if (arguments_.length) throw Error('DBR07C_CREDENTIAL_INPUT_DENIED');
            return step(async () => { const credential = await readExternalCredential(); windowAdmission();
              if (!lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
              return controller.localPayloadDigest(artifactId, credential); });
          },
          recover: (remoteId: string, digest: string, ...arguments_: unknown[]) => {
            if (arguments_.length) throw Error('DBR07C_CREDENTIAL_INPUT_DENIED');
            return step(async () => { const credential = await readExternalCredential(); windowAdmission();
              if (!lease.active()) throw Error('DBR07C_SESSION_UNAVAILABLE');
              return controller.recover(remoteId, credential, digest); });
          },
          assertLostCustodyRefusesEnrollment: () => step(() => controller.assertLostCustodyRefusesEnrollment()),
          async close() {
            lease.revoke();
            try { await disposeController(); } catch { throw Error('DBR07C_CLOSE_UNVERIFIED'); }
            return { closed: true };
          },
        });
      } catch {
        revoke?.();
        try { await dispose?.(); } catch { /* Preserve bounded diagnostics. */ }
        try { console.warn(`DBR07C_OPEN_STAGE=${stage}`); } catch { /* Diagnostic output cannot change admission. */ }
        throw Error('DBR07C_OPEN_UNVERIFIED');
      }
    } }) });
}
