import projectIdentity from '../../../config/expo-project.json';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from '../../data/backup/development-admission';
import { GOOGLE_DRIVE_APPDATA_SCOPE, type NativeGoogleAuthorization, type GoogleAuthorizationGrant } from '../../data/backup/google-drive-authorization';
import type { DriveHttp, DriveResponse } from './google-drive-http';
import { fitsUtf8 } from '../../data/backup/byte-bounds';
import { googleRsaPublicKey } from './google-rsa-key';

export type NativeGoogleFacts = Readonly<{ version: 1; development: true; platform: 'android' | 'ios';
  applicationId: string; nativeClientId: string; audience: string }>;
/** Implemented by the local Expo module. No identity or token is inferred from requested scopes. */
export type NativeGoogleSdk = Readonly<{
  facts(): NativeGoogleFacts | null;
  epoch(): number;
  cancelAttempt(nonce: string): void;
  currentAccount(): string | null;
  authenticate(nonce: string, audience: string): Promise<{ status: 'cancelled'; epoch: number } | { status: 'authenticated'; idToken: string; epoch: number }>;
  authorize(accountId: string, interactive: boolean): Promise<GoogleAuthorizationGrant | null>;
  signOut(accountId: string): Promise<void>; revokeAccess(accountId: string): Promise<void>; invalidate(epoch: number): boolean;
  request(input: { id: string; method: string; url: string; token: string | null; body: string | null;
    contentType: string | null; maximumBytes: number; uploadLength: number | null; epoch: number }): Promise<DriveResponse>;
  cancel(id: string): void;
  verifyRSA(publicKey: string, data: string, signature: string): Promise<boolean>;
}>;
function fail(): never { throw new Error('Native Google development capability unavailable'); }
const clientId = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(value);
const base64 = (bytes: Uint8Array) => { let raw = ''; for (const b of bytes) raw += String.fromCharCode(b); return btoa(raw); };

/** Uses actual native bounded I/O and RSA rather than relying on unverified Hermes fetch/WebCrypto support. */
export function createNativeGoogleSdkBinding(admission: BackupDevelopmentAdmission, sdk: NativeGoogleSdk, input: {
  platform: 'android' | 'ios'; assertWindow(): void; waitForForeground?(): Promise<void>;
  privateDiagnostic?: (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => void;
}) {
  const diagnostic = (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => {
    try { input.privateDiagnostic?.(stage, outcome); } catch { /* Diagnostics cannot affect admission. */ }
  };
  diagnostic('sdk_binding_admission', 'reached');
  try { requireBackupDevelopment(admission); diagnostic('sdk_binding_admission', 'completed'); }
  catch (error) { diagnostic('sdk_binding_admission', 'exception'); throw error; }
  diagnostic('sdk_native_facts', 'reached');
  let initial: NativeGoogleFacts | null;
  try { initial = sdk.facts(); }
  catch (error) { diagnostic('sdk_native_facts', 'exception'); throw error; }
  if (!initial || initial.version !== 1 || initial.development !== true || initial.platform !== input.platform ||
    initial.applicationId !== (input.platform === 'android' ? projectIdentity.androidPackage : projectIdentity.iosBundleIdentifier) ||
    !clientId(initial.audience) || !clientId(initial.nativeClientId)) {
    diagnostic('sdk_native_facts', 'rejected'); fail();
  }
  const facts = Object.freeze({ ...initial });
  diagnostic('sdk_native_facts', 'completed');
  diagnostic('sdk_native_methods', 'reached');
  if (!['epoch', 'cancelAttempt', 'currentAccount', 'authenticate', 'authorize', 'signOut', 'revokeAccess', 'invalidate', 'request', 'cancel', 'verifyRSA'].every(key => typeof sdk[key as keyof NativeGoogleSdk] === 'function')) {
    diagnostic('sdk_native_methods', 'rejected'); fail();
  }
  diagnostic('sdk_native_methods', 'completed');
  diagnostic('sdk_initial_epoch', 'reached');
  let observedEpoch: number;
  try { observedEpoch = sdk.epoch(); diagnostic('sdk_initial_epoch', 'completed'); }
  catch (error) { diagnostic('sdk_initial_epoch', 'exception'); throw error; }
  let closed = false, serial = 0, sequence = 0, interactive = 0, challenge: string | null = null;
  const pending = new Set<string>();
  function check(allowNewEpoch = false) {
    requireBackupDevelopment(admission); input.assertWindow();
    const current = sdk.facts();
    if (closed || !current || Object.keys(facts).some(key => current[key as keyof NativeGoogleFacts] !== facts[key as keyof NativeGoogleFacts])) fail();
    if (!allowNewEpoch && sdk.epoch() !== observedEpoch) fail();
  }
  async function request(method: string, url: string, maximumBytes: number, token?: string, body?: string, contentType?: string, uploadLength?: number) {
    check(); const operation = serial, epoch = sdk.epoch(), id = admission.runtimeId + '-' + (++sequence);
    if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || maximumBytes > 40 * 1024 * 1024 ||
      (body !== undefined && !fitsUtf8(body, 40 * 1024 * 1024))) fail();
    pending.add(id);
    const timeout = setTimeout(() => sdk.cancel(id), 60_000);
    try {
      const response = await sdk.request({ id, method, url, token: token ?? null, body: body ?? null, contentType: contentType ?? null, maximumBytes, uploadLength: uploadLength ?? null, epoch });
      check(); if (operation !== serial || epoch !== sdk.epoch() || !response || !Number.isInteger(response.status) || response.status < 100 || response.status > 599 ||
        typeof response.body !== 'string' || !fitsUtf8(response.body, maximumBytes)) fail();
      return response;
    } catch { fail(); } finally { clearTimeout(timeout); pending.delete(id); }
  }
  async function grant(accountId: string, explicit: boolean) {
    check(); const operation = serial;
    if (sdk.currentAccount() !== accountId) fail();
    if (explicit) interactive++;
    let value: GoogleAuthorizationGrant | null;
    try { value = await sdk.authorize(accountId, explicit); if (explicit) await input.waitForForeground?.(); }
    finally { if (explicit) interactive--; }
    check(); if (operation !== serial || sdk.currentAccount() !== accountId) fail();
    if (!value) return null; // Resolution needed during refresh, refused scope, cancellation or missing grant.
    if (value.accountId !== accountId || !Array.isArray(value.grantedScopes) || !value.grantedScopes.includes(GOOGLE_DRIVE_APPDATA_SCOPE) ||
      !value.grantedScopes.includes('openid') || typeof value.accessToken !== 'string' || !value.accessToken.length || value.accessToken.length > 4096) fail();
    // AuthorizationResult does not expose the selected account on Android. A requested account/email is not sufficient proof.
    const response = await request('GET', 'https://www.googleapis.com/oauth2/v3/userinfo', 16 * 1024, value.accessToken);
    if (response.status !== 200) fail();
    let identity: { sub?: unknown }; try { identity = JSON.parse(response.body); } catch { fail(); }
    check(); if (operation !== serial || sdk.currentAccount() !== accountId || identity!.sub !== accountId) fail();
    return Object.freeze({ ...value, grantedScopes: Object.freeze([...value.grantedScopes]) });
  }
  const native: NativeGoogleAuthorization = Object.freeze({
    configuration() { check(); return { platform: facts.platform, audience: facts.audience, nativeClientId: facts.nativeClientId, applicationId: facts.applicationId }; },
    currentAccount() { check(); return sdk.currentAccount(); },
    async authenticate(options) {
      check(true); if (options.explicitConsent !== true || options.audience !== facts.audience || !/^[a-f0-9]{64}$/.test(options.nonce)) fail();
      const operation = ++serial; interactive++; challenge = options.nonce;
      try { const result = await sdk.authenticate(options.nonce, options.audience); await input.waitForForeground?.(); check(true); if (operation !== serial || result.epoch !== sdk.epoch()) fail();
        observedEpoch = result.epoch; return result.status === 'authenticated' ? { status: result.status, idToken: result.idToken } : { status: result.status }; }
      finally { interactive--; }
    },
    authorizeDrive(options) { if (options.explicitConsent !== true || options.scope !== GOOGLE_DRIVE_APPDATA_SCOPE) fail(); return grant(options.accountId, true); },
    refreshSilently(accountId) { return grant(accountId, false); },
    async signOut(accountId) { check(); const operation = ++serial, epoch = observedEpoch; await sdk.signOut(accountId); check(true);
      if (operation !== serial || sdk.epoch() !== epoch + 1) fail(); observedEpoch = epoch + 1; },
    async revokeAccess(accountId) { check(); const operation = ++serial, epoch = observedEpoch; await sdk.revokeAccess(accountId); check(true);
      if (operation !== serial || sdk.epoch() !== epoch + 1) fail(); observedEpoch = epoch + 1; },
  });
  const http: DriveHttp = Object.freeze({ request(options) {
    const url = new URL(options.url);
    if (url.origin !== 'https://www.googleapis.com' || !/^\/(?:upload\/)?drive\/v3\//.test(url.pathname) || url.username || url.password ||
      ['access_token', 'id_token', 'refresh_token'].some(key => url.searchParams.has(key))) fail();
    return request(options.method, url.href, options.maximumBytes, options.token, options.body, options.contentType, options.uploadLength);
  } });
  return Object.freeze({ native, http, client: Object.freeze({ platform: facts.platform, nativeClientId: facts.nativeClientId, audience: facts.audience }),
    async keys(): Promise<readonly JsonWebKey[]> {
      const response = await request('GET', 'https://www.googleapis.com/oauth2/v3/certs', 64 * 1024);
      if (response.status !== 200) fail(); let keys: unknown;
      try { keys = JSON.parse(response.body).keys; } catch { fail(); }
      if (!Array.isArray(keys) || keys.length < 1 || keys.length > 16) fail(); return keys;
    },
    async verifySignature(jwk: JsonWebKey, data: Uint8Array, signature: Uint8Array) {
      check(); const operation = serial, epoch = sdk.epoch();
      const verified = await sdk.verifyRSA(base64(googleRsaPublicKey(jwk, facts.platform === 'android' ? 'spki' : 'pkcs1')), base64(data), base64(signature));
      check(); if (operation !== serial || epoch !== sdk.epoch()) fail(); return verified === true;
    },
    /** System consent may temporarily leave the app. No credential/storage/network work is admitted while inactive.
     * Only that explicit SDK interaction can finish when foreground resumes. Ordinary I/O is cancelled immediately. */
    suspend() { for (const id of pending) sdk.cancel(id); if (!interactive) { serial++; if (sdk.invalidate(observedEpoch)) observedEpoch++; } },
    close() { closed = true; serial++; for (const id of pending) sdk.cancel(id); if (challenge) sdk.cancelAttempt(challenge); sdk.invalidate(observedEpoch); },
  });
}

/** No native module resolution in Expo Go, production, or app startup. Explicit admitted synthetic harness only. */
export async function loadNativeGoogleSdkBinding(admission: BackupDevelopmentAdmission, assertWindow: () => void,
    privateDiagnostic?: (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => void) {
  const diagnostic = (stage: string, outcome: 'reached' | 'completed' | 'rejected' | 'exception') => {
    try { privateDiagnostic?.(stage, outcome); } catch { /* Diagnostics cannot affect admission. */ }
  };
  diagnostic('sdk_admission', 'reached');
  try { requireBackupDevelopment(admission); diagnostic('sdk_admission', 'completed'); }
  catch (error) { diagnostic('sdk_admission', 'exception'); throw error; }
  diagnostic('sdk_runtime_imports', 'reached');
  let Platform: typeof import('react-native').Platform;
  let AppState: typeof import('react-native').AppState;
  let Constants: typeof import('expo-constants').default;
  try {
    ({ Platform, AppState } = await import('react-native'));
    ({ default: Constants } = await import('expo-constants'));
  } catch (error) { diagnostic('sdk_runtime_imports', 'exception'); throw error; }
  diagnostic('sdk_runtime_imports', 'completed');
  diagnostic('sdk_platform_gate', 'reached');
  if (!__DEV__ || Constants.executionEnvironment === 'storeClient' || !['android', 'ios'].includes(Platform.OS)) {
    diagnostic('sdk_platform_gate', 'rejected'); return null;
  }
  diagnostic('sdk_platform_gate', 'completed');
  let stage = 'sdk_module_import';
  try {
    diagnostic(stage, 'reached');
    const { requireOptionalNativeModule } = await import('expo-modules-core');
    diagnostic(stage, 'completed');
    stage = 'sdk_module_resolve'; diagnostic(stage, 'reached');
    const sdk = requireOptionalNativeModule<NativeGoogleSdk>('TanikBackupGoogle');
    if (!sdk) { diagnostic(stage, 'rejected'); return null; }
    diagnostic(stage, 'completed');
    stage = 'sdk_capability_binding'; diagnostic(stage, 'reached');
    const binding = createNativeGoogleSdkBinding(admission, sdk, { platform: Platform.OS as 'android' | 'ios', assertWindow,
      privateDiagnostic: diagnostic,
      async waitForForeground() {
        if (AppState.currentState === 'active') return;
        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => { listener.remove(); reject(new Error('Native consent foreground resume unavailable')); }, 10_000);
          const listener = AppState.addEventListener('change', state => { if (state === 'active') { clearTimeout(timeout); listener.remove(); resolve(); } });
        });
      } });
    diagnostic(stage, 'completed');
    stage = 'sdk_appstate_subscription'; diagnostic(stage, 'reached');
    const listener = AppState.addEventListener('change', state => { if (state !== 'active') binding.suspend(); });
    diagnostic(stage, 'completed');
    return Object.freeze({ ...binding, close() { listener.remove(); binding.close(); } });
  } catch { diagnostic(stage, 'exception'); return null; }
}
