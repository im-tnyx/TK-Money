import { createGoogleIdentityKeysReader } from '../../src/platform/backup/google-identity-keys';
import assert from 'node:assert/strict';
import test from 'node:test';
import { generateKeyPairSync, sign, webcrypto } from 'node:crypto';
import { createGoogleDriveAuthorization, GOOGLE_DRIVE_APPDATA_SCOPE, type NativeGoogleAuthorization, type GoogleAuthorizationGrant } from '../../src/data/backup/google-drive-authorization';
import { createGoogleIdentityVerifier } from '../../src/data/backup/google-identity-verifier';
import { loadNativeGoogleAuthorization } from '../../src/platform/backup/native-google-authorization';
import { candidateAdmission, candidateRandom, protectedFixture } from '../fixtures/backup-candidate';
// Explicit mock identity/token strings: no actual OAuth client/account/token is configured or issued.
const client = { platform: 'android' as const, audience: 'synthetic-audience.apps.googleusercontent.com', nativeClientId: 'synthetic-native.apps.googleusercontent.com' };
function fixture() {
  let now = 1_000_000, subject = 'synthetic-subject', permission = 'synthetic-permission', cancel = false, revoke = false, refreshes = 0;
  let scopes = [GOOGLE_DRIVE_APPDATA_SCOPE], wait: Promise<void> | undefined;
  const store = protectedFixture();
  const grant = (): GoogleAuthorizationGrant => ({ accountId: subject, accessToken: 'synthetic-token-' + now, grantedScopes: scopes, expiresAt: now + 3_600_000 });
  const sdk: NativeGoogleAuthorization = { configuration: () => ({ ...client, applicationId: 'com.tanik' }), authenticate: async () => { if (wait) await wait; return cancel ? { status: 'cancelled' } : { status: 'authenticated', idToken: 'synthetic-id-token' }; },
    currentAccount: () => subject, authorizeDrive: async input => { assert.equal(input.scope, GOOGLE_DRIVE_APPDATA_SCOPE); return cancel ? null : grant(); },
    refreshSilently: async () => { refreshes++; return revoke ? null : grant(); }, signOut: async () => {}, revokeAccess: async () => { if (revoke) throw new Error('revocation unavailable'); } };
  const options = { client, native: sdk, random: candidateRandom, now: () => now,
    verifyIdentity: async () => ({ accountId: 'synthetic-subject' }), verifyDrive: async () => ({ permissionId: permission }) };
  const auth = createGoogleDriveAuthorization(candidateAdmission(), store.store, options);
  return { auth, sdk, store, options, advance() { now += 61_000; }, setScopes(v: string[]) { scopes = v; }, setSubject(v: string) { subject = v; },
    setPermission(v: string) { permission = v; }, setCancel(v: boolean) { cancel = v; }, setRevoked(v: boolean) { revoke = v; },
    setWait(v: Promise<void>) { wait = v; }, refreshes: () => refreshes };
}

test('explicit authentication and Drive authorization precede verified protected token commit, with no token in snapshots', async () => {
  const f = fixture(); assert.equal(await f.auth.connect(false), false); assert.equal(await f.auth.connect(true), true);
  const account = (await f.auth.admit())!; assert.equal(account.accountId, 'synthetic-subject');
  await f.auth.withAccessToken(account, async (token, permission) => { assert.match(token, /^synthetic-token/); assert.equal(permission, 'synthetic-permission'); });
  assert.ok(!JSON.stringify(f.auth.getSnapshot()).includes('synthetic-token'));
  assert.ok([...f.store.records.keys()].every(name => name.startsWith('tkmoney.provider.google-drive.candidate.v1.')));
  const restarted = createGoogleDriveAuthorization(candidateAdmission(), f.store.store, f.options); assert.deepEqual(await restarted.admit(), account);
});

test('OAuth cancellation, missing/revoked/broad scope and stable account mismatch cannot claim a connected provider', async () => {
  for (const scenario of ['cancel', 'missing', 'broad', 'account'] as const) {
    const f = fixture(); if (scenario === 'cancel') f.setCancel(true); if (scenario === 'missing') f.setScopes([]);
    if (scenario === 'broad') f.setScopes([GOOGLE_DRIVE_APPDATA_SCOPE, 'https://www.googleapis.com/auth/drive']); if (scenario === 'account') f.setSubject('other');
    assert.equal(await f.auth.connect(true), false); assert.equal(await f.auth.admit(), null);
  }
});

test('expiry rotates protected token through silent native authorization; revoked access or absent silent capability defers', async () => {
  const f = fixture(); await f.auth.connect(true); const account = (await f.auth.admit())!;
  f.advance(); await f.auth.withAccessToken(account, async () => {}); assert.equal(f.refreshes(), 1);
  f.advance(); f.setRevoked(true); await assert.rejects(f.auth.withAccessToken(account, async () => {}));
  assert.equal(await f.auth.disconnect(true), false); assert.equal(await f.auth.admit(), null);
  const other = fixture(); await other.auth.connect(true); const admitted = (await other.auth.admit())!; other.advance();
  const noRefresh = createGoogleDriveAuthorization(candidateAdmission(), other.store.store, { ...other.options, native: { ...other.sdk, refreshSilently: undefined } });
  assert.equal(await noRefresh.admit(), null); assert.equal(noRefresh.getSnapshot().status, 'deferred');
  await assert.rejects(noRefresh.withAccessToken(admitted, async () => {}));
});

test('account switching, changed Drive principal, disconnect and stale consent callbacks refuse old sessions', async () => {
  const f = fixture(); await f.auth.connect(true); const account = (await f.auth.admit())!;
  f.setSubject('different-account'); await assert.rejects(f.auth.withAccessToken(account, async () => {})); f.setSubject('synthetic-subject');
  f.advance(); f.setPermission('other-permission'); await assert.rejects(f.auth.withAccessToken(account, async () => {}));
  await f.auth.disconnect(); assert.equal(await f.auth.admit(), null);
  const delayed = fixture(); let release!: () => void; delayed.setWait(new Promise<void>(r => { release = r; }));
  const connecting = delayed.auth.connect(true); await new Promise<void>(r => setImmediate(r));
  await delayed.auth.disconnect(); release(); assert.equal(await connecting, false); assert.equal(await delayed.auth.admit(), null);
});

test('cross-runtime authentication intent fences an older consent response and protected readback corruption fails closed', async () => {
  const f = fixture(); let release!: () => void; f.setWait(new Promise<void>(r => { release = r; }));
  const connecting = f.auth.connect(true); await new Promise<void>(r => setImmediate(r));
  const next = createGoogleDriveAuthorization(candidateAdmission(), f.store.store, { ...f.options, native: { ...f.sdk, authenticate: async () => ({ status: 'authenticated', idToken: 'synthetic-id-token' }) } });
  assert.equal(await next.connect(true), true); release(); assert.equal(await connecting, false);
  const token = [...f.store.records.keys()].find(k => k.includes('.token.'))!; f.store.records.set(token, '{'); assert.equal(await next.admit(), null);
});

test('unsupported native capability is lazy and unavailable in Expo Go/production, without fake connected state', async () => {
  let calls = 0;
  for (const facts of [{ development: true, platform: 'android', executionEnvironment: 'storeClient' }, { development: false, platform: 'ios', executionEnvironment: 'standalone' }])
    assert.equal(await loadNativeGoogleAuthorization({ ...facts, load: async () => { calls++; throw new Error('missing module'); } }), null);
  assert.equal(calls, 0);
  assert.equal(await loadNativeGoogleAuthorization({ development: true, platform: 'android', executionEnvironment: 'standalone', load: async () => { throw new Error('missing'); } }), null);
  const f = fixture(), absent = createGoogleDriveAuthorization(candidateAdmission(), f.store.store, { ...f.options, native: null });
  assert.equal(await absent.connect(true), false); assert.equal(await absent.admit(), null);
  const wrongClient = createGoogleDriveAuthorization(candidateAdmission(), f.store.store, { ...f.options, client: { ...client, nativeClientId: 'another-synthetic.apps.googleusercontent.com' } });
  assert.equal(await wrongClient.connect(true), false);
});

test('Google JWT identity is signature/issuer/audience/nonce/time verified using standard WebCrypto, with no decode-only fallback', async () => {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 }), jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'synthetic-key', alg: 'RS256', use: 'sig' };
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'synthetic-key' })).toString('base64url');
  const issue = (claims: Record<string, unknown>) => {
    const body = header + '.' + Buffer.from(JSON.stringify(claims)).toString('base64url'); return body + '.' + sign('sha256', Buffer.from(body), pair.privateKey).toString('base64url');
  };
  const claims = { iss: 'https://accounts.google.com', aud: client.audience, sub: 'synthetic-subject', azp: client.nativeClientId, nonce: 'synthetic-nonce', iat: 1000, exp: 2000 };
  const expected = { audience: client.audience, nonce: 'synthetic-nonce', authorizedParty: client.nativeClientId };
  const keys = createGoogleIdentityKeysReader((async (url, options) => { assert.equal(url, 'https://www.googleapis.com/oauth2/v3/certs'); assert.equal(options?.redirect, 'error');
    assert.equal(options?.headers, undefined); return new Response(JSON.stringify({ keys: [jwk] })); }) as typeof fetch);
  const verify = createGoogleIdentityVerifier({ subtle: webcrypto.subtle as SubtleCrypto, now: () => 1_100_000, keys });
  assert.deepEqual(await verify(issue(claims), expected), { accountId: 'synthetic-subject' });
  for (const patch of [{ azp: 'wrong-party' }, { nonce: 'wrong' }, { aud: 'wrong' }, { iss: 'wrong' }, { exp: 1000 }]) await assert.rejects(verify(issue({ ...claims, ...patch }), expected));
  await assert.rejects(verify(issue(claims).slice(0, -10) + 'x'.repeat(10), expected));
  await assert.rejects(createGoogleIdentityVerifier({ subtle: null, now: () => 1_100_000, keys: async () => [jwk] })(issue(claims), expected));
});

test('revocation during post-grant verification persists local disconnect but reports remote result unverified', async () => {
  const f = fixture(); let entered!: () => void, release!: () => void, revocations = 0;
  const waiting = new Promise<void>(r => { release = r; }), started = new Promise<void>(r => { entered = r; });
  const native = { ...f.sdk, revokeAccess: async () => { revocations++; } };
  const auth = createGoogleDriveAuthorization(candidateAdmission(), f.store.store, { ...f.options, native,
    verifyDrive: async () => { entered(); await waiting; return { permissionId: 'synthetic-permission' }; } });
  const connecting = auth.connect(true); await started;
  assert.equal(await auth.disconnect(true), false); // No committed/verified account is available for exact-account revocation.
  release(); assert.equal(await connecting, false); assert.equal(revocations, 0); assert.equal(await auth.admit(), null);
  assert.equal(auth.getSnapshot().status, 'disconnected');
  const restarted = createGoogleDriveAuthorization(candidateAdmission(), f.store.store, { ...f.options, native });
  assert.equal(await restarted.admit(), null);
});
