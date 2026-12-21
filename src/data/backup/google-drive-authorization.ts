import projectIdentity from '../../../config/expo-project.json';
import { DriveProviderError } from './google-drive-errors';
import { bytesToHex } from '@noble/hashes/utils.js';
import type { ProtectedStore } from './protected-custody';
import type { CloudAdmission } from './cloud-coordinator';
import { requireBackupDevelopment, type BackupDevelopmentAdmission } from './development-admission';
export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export type GoogleAuthorizationGrant = Readonly<{ accountId: string; accessToken: string; grantedScopes: readonly string[];
  /** Native/provider attestation only. Null means unknown provider expiry; the local lease is NOT an expiry guarantee. */
  expiresAt: number | null }>;
/** Native bridge must use Credential Manager + AuthorizationClient (Android), GIDSignIn/addScopes (iOS).
 * Identity authentication alone is insufficient. No app-managed browser OAuth, embedded secret or server auth-code exchange. */
export type NativeGoogleAuthorization = Readonly<{
  configuration(): { platform: 'android' | 'ios'; audience: string; nativeClientId: string; applicationId: string };
  authenticate(input: { nonce: string; audience: string; explicitConsent: true }): Promise<{ status: 'cancelled' } | { status: 'authenticated'; idToken: string }>;
  authorizeDrive(input: { accountId: string; scope: typeof GOOGLE_DRIVE_APPDATA_SCOPE; explicitConsent: true }): Promise<GoogleAuthorizationGrant | null>;
  currentAccount(): string | null;
  /** Must NEVER launch a consent/account/password/biometric UI. Absent capability means deferred execution. */
  refreshSilently?: (accountId: string) => Promise<GoogleAuthorizationGrant | null>;
  signOut(accountId: string): Promise<void>;
  revokeAccess(accountId: string): Promise<void>;
}>;
export type GooglePublicClient = Readonly<{ platform: 'android' | 'ios'; audience: string; nativeClientId: string }>;
type Token = { version: 1; accountId: string; connectionId: string; permissionId: string; leaseUntil: number; accessToken: string };
type Connection = { version: 1; status: 'connected'; accountId: string; connectionId: string; permissionId: string; tokenId: string } |
  { version: 1; status: 'disconnected' } | { version: 1; status: 'connecting'; attemptId: string };
const prefix = 'tkmoney.provider.google-drive.candidate.v1.';
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const subject = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(value);
const secret = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !/[\s\u0000-\u001f\u007f-\uffff]/.test(value);
function fail(): never { throw new Error('Google Drive authorization unavailable'); }
function parse(raw: string, fields: string[]) {
  if (raw.length > 6000) fail();
  let value: unknown; try { value = JSON.parse(raw); } catch { fail(); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || JSON.stringify(value) !== raw ||
    JSON.stringify(Object.keys(value).sort()) !== JSON.stringify(fields.sort())) fail();
  return value as Record<string, unknown>;
}
/** Protected token namespaces are separate from encryption roots. No OAuth refresh token is invented or persisted. */
export function createGoogleDriveAuthorization(admission: BackupDevelopmentAdmission,
  store: Pick<ProtectedStore, 'read' | 'write' | 'exclusive' | 'assertWindow'>, input: {
    client: GooglePublicClient; native: NativeGoogleAuthorization | null; random(size: number): Promise<Uint8Array>; now(): number;
    verifyIdentity(idToken: string, expected: { nonce: string; audience: string; authorizedParty: string }): Promise<{ accountId: string }>;
    /** Verify actual appDataFolder access and bind Drive user.permissionId, not just requested configuration scopes. */
    verifyDrive(accessToken: string): Promise<{ permissionId: string }>;
  }) {
  requireBackupDevelopment(admission);
  input = { ...input, client: Object.freeze({ ...input.client }) };
  if (!['android', 'ios'].includes(input.client.platform) || !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(input.client.audience) ||
    !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(input.client.nativeClientId)) fail();
  let disabled = false;
  let generation = 0, busy = false, connection: CloudAdmission | null = null;
  let status: 'unavailable' | 'disconnected' | 'connecting' | 'connected' | 'deferred' = input.native ? 'disconnected' : 'unavailable';
  const native = () => { if (!input.native) fail(); return input.native; };
  const check = (operation: number) => { requireBackupDevelopment(admission); store.assertWindow(); if (operation !== generation) fail(); };
  function checkConfiguration() {
    const configuration = native().configuration();
    if (configuration.platform !== input.client.platform || configuration.audience !== input.client.audience ||
      configuration.nativeClientId !== input.client.nativeClientId || configuration.applicationId !==
      (input.client.platform === 'android' ? projectIdentity.androidPackage : projectIdentity.iosBundleIdentifier)) fail();
  }

  async function randomId(size = 16) {
    const bytes = await input.random(size);
    try { if (!(bytes instanceof Uint8Array) || bytes.length !== size) fail(); return bytesToHex(bytes); } finally { bytes.fill(0); }
  }
  async function write(name: string, value: unknown, operation: number) {
    check(operation); const raw = JSON.stringify(value); if (raw.length > 6000) fail();
    await store.write(prefix + name, raw); check(operation);
    if (await store.read(prefix + name) !== raw) fail(); check(operation);
  }
  async function head(): Promise<Connection | null> {
    const raw = await store.read(prefix + 'connection'); if (raw === null) return null;
    let basic: unknown; try { basic = JSON.parse(raw); } catch { fail(); }
    const inactive = (basic as Connection)?.status === 'disconnected', connecting = (basic as Connection)?.status === 'connecting';
    const value = parse(raw, inactive ? ['version', 'status'] : connecting ? ['version', 'status', 'attemptId'] : ['version', 'status', 'accountId', 'connectionId', 'permissionId', 'tokenId']);
    if (value.version !== 1 || (inactive ? value.status !== 'disconnected' : connecting ? value.status !== 'connecting' || !id(value.attemptId) : value.status !== 'connected' ||
      !subject(value.accountId) || !id(value.connectionId) || !subject(value.permissionId) || !id(value.tokenId))) fail();
    return value as unknown as Connection;
  }
  function validGrant(grant: GoogleAuthorizationGrant | null, accountId: string): grant is GoogleAuthorizationGrant {
    const scopes = grant?.grantedScopes;
    return !!grant && grant.accountId === accountId && secret(grant.accessToken) && Array.isArray(scopes) &&
      scopes.includes(GOOGLE_DRIVE_APPDATA_SCOPE) && scopes.every(s => [GOOGLE_DRIVE_APPDATA_SCOPE, 'openid', 'email', 'profile',
        'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile'].includes(s)) &&
      (grant.expiresAt === null || Number.isSafeInteger(grant.expiresAt) && grant.expiresAt > input.now() + 30_000);
  }
  async function persistToken(grant: GoogleAuthorizationGrant, current: Omit<Extract<Connection, { status: 'connected' }>, 'tokenId'>, operation: number) {
    const tokenId = await randomId(), leaseUntil = Math.min(input.now() + 60_000, grant.expiresAt === null ? Infinity : grant.expiresAt - 30_000);
    if (!Number.isSafeInteger(leaseUntil) || leaseUntil <= input.now()) fail();
    const token: Token = { version: 1, accountId: current.accountId, connectionId: current.connectionId,
      permissionId: current.permissionId, leaseUntil, accessToken: grant.accessToken };
    await write('token.' + tokenId, token, operation); await write('connection', { ...current, tokenId }, operation);
    return token;
  }
  function matches(expected: CloudAdmission, current: Connection | null): current is Extract<Connection, { status: 'connected' }> {
    return !!current && current.status === 'connected' && expected.provider === 'google-drive' &&
      current.accountId === expected.accountId && current.connectionId === expected.connectionId;
  }
  async function withAccessToken<T>(expected: CloudAdmission, work: (token: string, permissionId: string, assertCurrent: () => void) => Promise<T>): Promise<T> {
    const operation = generation;
    if (disabled) fail();
    try {
      return await store.exclusive(async () => {
        check(operation); checkConfiguration(); const sdk = native(), current = await head(); check(operation);
        if (!matches(expected, current) || sdk.currentAccount() !== current.accountId) fail();
        const assertSession = () => { check(operation); checkConfiguration(); if (sdk.currentAccount() !== current.accountId) fail(); };
        assertSession(); const raw = await store.read(prefix + 'token.' + current.tokenId); if (!raw) fail();
        const value = parse(raw, ['version', 'accountId', 'connectionId', 'permissionId', 'leaseUntil', 'accessToken']);
        if (value.version !== 1 || value.accountId !== current.accountId || value.connectionId !== current.connectionId ||
          value.permissionId !== current.permissionId || !Number.isSafeInteger(value.leaseUntil) || (value.leaseUntil as number) > input.now() + 60_000 || !secret(value.accessToken)) fail();
        let token = value as unknown as Token;
        if (token.leaseUntil <= input.now()) {
          if (!sdk.refreshSilently) { status = 'deferred'; fail(); }
          const fresh = await sdk.refreshSilently(current.accountId); assertSession();
          if (fresh === null) { status = 'deferred'; fail(); } // Native resolution/reauthorization required; never prompt during backup.
          if (!validGrant(fresh, current.accountId) || sdk.currentAccount() !== current.accountId) fail();
          const proof = await input.verifyDrive(fresh.accessToken); assertSession();
          if (proof.permissionId !== current.permissionId) fail();
          const { tokenId: _old, ...fields } = current; token = await persistToken(fresh, fields, operation);
        }
        const assertCurrent = () => {
          assertSession(); if (token.leaseUntil <= input.now()) { status = 'deferred'; fail(); }
        };
        assertCurrent();
        const result = await work(token.accessToken, current.permissionId, assertCurrent); assertSession();
        if (!matches(expected, await head()) || sdk.currentAccount() !== current.accountId) fail();
        assertSession(); status = 'connected'; return result;
      });
    } catch (error) {
      if (operation !== generation) fail(); // A stale failure must not invalidate/publish over a newer connection.
      if (error instanceof DriveProviderError) throw error;
      if (status !== 'deferred') status = 'unavailable'; connection = null; fail();
    }
  }
  return Object.freeze({ withAccessToken,
    getSnapshot: () => Object.freeze({ status, connection }),
    async connect(explicitConsent: boolean): Promise<boolean> {
      if (explicitConsent !== true || busy || !input.native) return false;
      busy = true; disabled = false; const operation = ++generation; connection = null; status = 'connecting';
      try {
        checkConfiguration();
        const attemptId = await randomId(); check(operation);
        await store.exclusive(() => write('connection', { version: 1, status: 'connecting', attemptId }, operation));
        const nonce = await randomId(32); check(operation);
        const identity = await native().authenticate({ nonce, audience: input.client.audience, explicitConsent: true }); check(operation);
        if (identity.status === 'cancelled') { status = 'disconnected'; return false; }
        const verified = await input.verifyIdentity(identity.idToken, { nonce, audience: input.client.audience, authorizedParty: input.client.nativeClientId }); check(operation);
        if (!subject(verified.accountId) || native().currentAccount() !== verified.accountId) fail();
        const grant = await native().authorizeDrive({ accountId: verified.accountId, scope: GOOGLE_DRIVE_APPDATA_SCOPE, explicitConsent: true }); check(operation);
        if (grant === null) { status = 'disconnected'; return false; }
        if (!validGrant(grant, verified.accountId) || native().currentAccount() !== verified.accountId) fail();
        const proof = await input.verifyDrive(grant.accessToken); check(operation); if (!subject(proof.permissionId)) fail();
        const connectionId = await randomId(); check(operation);
        await store.exclusive(async () => {
          check(operation); checkConfiguration(); const pending = await head();
          if (pending?.status !== 'connecting' || pending.attemptId !== attemptId) fail();
          await persistToken(grant, { version: 1, status: 'connected', accountId: verified.accountId, connectionId, permissionId: proof.permissionId }, operation);
        });
        check(operation); checkConfiguration(); connection = Object.freeze({ provider: 'google-drive', accountId: verified.accountId, connectionId }); status = 'connected'; return true;
      } catch { if (operation === generation) { connection = null; status = 'unavailable'; } return false; }
      finally { busy = false; }
    },
    async admit(): Promise<CloudAdmission | null> {
      try {
        if (disabled) return null;
        const operation = generation; check(operation); native(); const current = await head(); check(operation);
        if (!current || current.status !== 'connected' || native().currentAccount() !== current.accountId) return null;
        const expected: CloudAdmission = { provider: 'google-drive', accountId: current.accountId, connectionId: current.connectionId };
        await withAccessToken(expected, async () => {}); check(operation); connection = Object.freeze(expected); return connection;
      } catch { connection = null; return null; }
    },
    async disconnect(revoke = false): Promise<boolean> {
      const operation = ++generation; disabled = true; connection = null; status = 'disconnected';
      try {
        let accountId: string | null = null;
        await store.exclusive(async () => { const current = await head(); if (current?.status === 'connected') accountId = current.accountId;
          await write('connection', { version: 1, status: 'disconnected' }, operation); });
        if (accountId && input.native && input.native.currentAccount() === accountId) {
          if (revoke) await input.native.revokeAccess(accountId); else await input.native.signOut(accountId);
        } else if (revoke) return false; // Connecting/unknown account is local disconnect only, never verified revocation.
        return operation === generation;
      } catch { return false; } // Local invalidation remains effective; no unverified remote revocation claim.
    },
    invalidate() { disabled = true; generation++; connection = null; status = 'unavailable'; },
  });
}
