import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { requireNativeModule } from 'expo-modules-core';
import { resolveV10RuntimeAdmission } from '../../src/platform/accounts/v10-runtime-admission';
import { getNativeV10DevelopmentOwner } from '../../src/platform/accounts/native-v10-account-candidate';
import { getAccountStorageStartup } from '../../src/platform/accounts/account-storage-startup';
import { openGoogleDriveAcceptance } from '../../src/platform/backup/native-google-acceptance';
import { PrivateCredentialHost, confirmRecoveryCode, readExternalCredential } from './credential-host';

const MARKER = 'TK_DBR07C_PRIVATE_RUNNER_V1';
const APK = '7b1e59809e5cc638ddc91fb3da7996be5689092cd5c27603889f90fd66bb85be';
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
  Object.defineProperty(target, '__TK_DBR07C_PRIVATE_HOST__', { configurable: false, enumerable: false,
    writable: false, value: PrivateCredentialHost });
  Object.defineProperty(target, '__TK_DBR07C_PRIVATE__', { configurable: false, enumerable: false, writable: false,
    value: Object.freeze({ marker: MARKER, async open(request: Request) {
      windowAdmission();
      if (opened || request?.syntheticData !== true || request.providerAcceptanceAuthorized !== true ||
          request.verifiedApkSha256 !== APK || request.androidBackupExclusionVerified !== true ||
          !['confirmed-new-synthetic', 'reinstall-or-new-device', 'unknown'].includes(request.installation)) throw Error('DBR07C_ADMISSION_DENIED');
      opened = true;
      try {
        const facts = requireNativeModule<{ facts(): unknown }>('TanikBackupGoogle').facts() as Record<string, unknown> | null;
        if (!facts || facts.version !== 1 || facts.development !== true || facts.applicationId !== 'com.tanik' ||
            facts.platform !== 'android' || facts.nativeClientId !== '335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com' ||
            facts.audience !== '335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com') throw Error('DBR07C_BINARY_DENIED');
        const config = Constants.expoConfig;
        const admission = resolveV10RuntimeAdmission({ platform: Platform.OS, dev: __DEV__, executionEnvironment: Constants.executionEnvironment,
          appOwnership: Constants.appOwnership, expoVersion: Constants.expoVersion, manifestRuntimeVersion: Constants.manifest2?.runtimeVersion,
          owner: config?.owner, slug: config?.slug, projectId: config?.extra?.eas?.projectId,
          previewMarker: config?.extra?.syntheticV10Preview, scopeKey: Constants.manifest2?.extra?.scopeKey });
        if (!admission || admission.kind !== 'development') throw Error('DBR07C_RUNTIME_DENIED');
        const owner = getNativeV10DevelopmentOwner(admission);
        // Reuse UI-owned startup; do not initialize, seed or replace its database here.
        if (getAccountStorageStartup(owner).getSnapshot() !== 'settled' || owner.backupUnavailableReason()) throw Error('DBR07C_OWNER_NOT_READY');
        const controller = await openGoogleDriveAcceptance({ ...request, admission, owner });
        let busy = false, closed = false;
        async function step<T>(work: () => Promise<T>): Promise<T> {
          windowAdmission();
          if (busy || closed) throw Error('DBR07C_SESSION_UNAVAILABLE');
          busy = true;
          try { const value = await work(); windowAdmission(); return value; }
          catch { throw Error('DBR07C_OPERATION_UNVERIFIED'); }
          finally { busy = false; }
        }
        return Object.freeze({
          connect: () => step(async () => ({ verified: !!await controller.connect(true) })),
          inventory: () => step(async () => ({ count: (await controller.inventory()).length })),
          enrollOff: (...arguments_: unknown[]) => {
            if (arguments_.length) throw Error('DBR07C_CREDENTIAL_INPUT_DENIED');
            return step(async () => {
              const began = performance.now();
              const value = await controller.enroll('off', confirmRecoveryCode);
              return { ready: value.custody === 'ready', elapsedMs: performance.now() - began };
            });
          },
          manual: () => step(() => controller.manual()),
          reconcile: () => step(async () => { await controller.reconcile(); return { invoked: true }; }),
          localPayloadDigest: (artifactId: string, ...arguments_: unknown[]) => {
            if (arguments_.length) throw Error('DBR07C_CREDENTIAL_INPUT_DENIED');
            return step(async () => { const credential = await readExternalCredential(); windowAdmission();
              return controller.localPayloadDigest(artifactId, credential); });
          },
          recover: (remoteId: string, digest: string, ...arguments_: unknown[]) => {
            if (arguments_.length) throw Error('DBR07C_CREDENTIAL_INPUT_DENIED');
            return step(async () => { const credential = await readExternalCredential(); windowAdmission();
              return controller.recover(remoteId, credential, digest); });
          },
          assertLostCustodyRefusesEnrollment: () => step(() => controller.assertLostCustodyRefusesEnrollment()),
          close: () => step(async () => { closed = true; await controller.close(); return { closed: true }; }),
        });
      } catch { throw Error('DBR07C_OPEN_UNVERIFIED'); }
    } }) });
}
