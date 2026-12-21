import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify, createPublicKey } from 'node:crypto';
import { createNativeGoogleSdkBinding, type NativeGoogleSdk, type NativeGoogleFacts } from '../../src/platform/backup/native-google-sdk';
import { createGoogleIdentityVerifier } from '../../src/data/backup/google-identity-verifier';
import { createGoogleDriveAuthorization, GOOGLE_DRIVE_APPDATA_SCOPE } from '../../src/data/backup/google-drive-authorization';
import { verifyGoogleDriveAccess } from '../../src/data/backup/google-drive-provider';
import { googleRsaPublicKey } from '../../src/platform/backup/google-rsa-key';
import { candidateAdmission, candidateRandom, protectedFixture } from '../fixtures/backup-candidate';

// All OAuth identity/configuration/access tokens in this file are synthetic. No Google SDK/device/network executes here.
const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'synthetic-native-key', alg: 'RS256', use: 'sig' };
function fixture(platform: 'android' | 'ios' = 'android') {
  const admission = candidateAdmission(), store = protectedFixture();
  let now = 1_000_000, epoch = 0, account: string | null = null, scopes = [GOOGLE_DRIVE_APPDATA_SCOPE, 'openid'], principal = 'synthetic-subject';
  let active = true, noRefresh = false, badNonce = false, corruptSignature = false, invalidations = 0, factsPatch = {};
  const foregroundWaiters: (() => void)[] = [];
  let waitAuth: Promise<void> | undefined, waitRequest: Promise<void> | undefined;
  const requests: Parameters<NativeGoogleSdk['request']>[0][] = [], cancellations: string[] = [], authorizationCalls: boolean[] = [];
  const facts: NativeGoogleFacts = { version: 1, development: true, platform, applicationId: 'com.tanik',
    audience: 'synthetic-native-audience.apps.googleusercontent.com', nativeClientId: 'synthetic-native-client.apps.googleusercontent.com' };
  const sdk: NativeGoogleSdk = {
    facts: () => ({ ...facts, ...factsPatch }), epoch: () => epoch, currentAccount: () => account, cancelAttempt() {},
    async authenticate(nonce) {
      epoch++; account = null; if (waitAuth) await waitAuth; account = 'synthetic-subject';
      const header = Buffer.from(JSON.stringify({ kid: jwk.kid, alg: 'RS256' })).toString('base64url');
      const claims = Buffer.from(JSON.stringify({ sub: account, iss: 'https://accounts.google.com', aud: facts.audience, azp: facts.nativeClientId,
        nonce: badNonce ? 'different' : nonce, iat: now / 1000, exp: now / 1000 + 3600 })).toString('base64url');
      const input = header + '.' + claims;
      return { status: 'authenticated', epoch, idToken: input + '.' + (corruptSignature ? Buffer.alloc(256) : sign('sha256', Buffer.from(input), pair.privateKey)).toString('base64url') };
    },
    async authorize(expected, interactive) { authorizationCalls.push(interactive); assert.equal(expected, account);
      return noRefresh && !interactive ? null : { accountId: expected, accessToken: 'synthetic-native-access', grantedScopes: scopes, expiresAt: now + 3_600_000 }; },
    async signOut() { epoch++; account = null; }, async revokeAccess() { epoch++; account = null; },
    invalidate(expected) { if (expected !== epoch) return false; invalidations++; epoch++; account = null; return true; }, cancel(id) { cancellations.push(id); },
    async request(input) {
      if (waitRequest) await waitRequest;
      if (input.epoch !== epoch) throw new Error('Synthetic stale queued native request');
      requests.push(input); const url = new URL(input.url);
      if (url.pathname.endsWith('/certs')) return { status: 200, body: JSON.stringify({ keys: [jwk] }) };
      if (url.pathname.endsWith('/userinfo')) return { status: 200, body: JSON.stringify({ sub: principal }) };
      if (url.pathname.endsWith('/about')) return { status: 200, body: JSON.stringify({ user: { permissionId: 'synthetic-permission' } }) };
      return { status: 200, body: JSON.stringify({ files: [] }) };
    },
    async verifyRSA(key, data, signature) {
      return verify('sha256', Buffer.from(data, 'base64'), createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: platform === 'android' ? 'spki' : 'pkcs1' }), Buffer.from(signature, 'base64'));
    },
  };
  const binding = createNativeGoogleSdkBinding(admission, sdk, { platform, assertWindow() { if (!active) throw new Error('Synthetic inactive native window'); },
    async waitForForeground() { if (!active) await new Promise<void>(resolve => { foregroundWaiters.push(resolve); }); } });
  const auth = createGoogleDriveAuthorization(admission, store.store, { client: binding.client, native: binding.native, random: candidateRandom, now: () => now,
    verifyIdentity: createGoogleIdentityVerifier({ subtle: null, now: () => now, keys: binding.keys, verifyNative: binding.verifySignature }),
    verifyDrive: token => verifyGoogleDriveAccess(binding.http, token) });
  return { admission, sdk, binding, auth, store, requests, cancellations, authorizationCalls, invalidations: () => invalidations,
    setFacts(value: object) { factsPatch = value; }, advance() { now += 61_000; }, setNoRefresh() { noRefresh = true; },
    setScopes(value: string[]) { scopes = value; }, setPrincipal(value: string) { principal = value; },
    setBadNonce() { badNonce = true; }, setBadSignature() { corruptSignature = true; },
    setActive(value: boolean) { active = value; if (active) foregroundWaiters.splice(0).forEach(resolve => resolve()); }, bumpSameAccountEpoch() { epoch++; },
    waitAuth(value: Promise<void>) { waitAuth = value; }, waitRequest(value: Promise<void>) { waitRequest = value; } };
}

test('native bridge requires issued synthetic admission and exact development/application/client facts', () => {
  for (const patch of [{ development: false }, { applicationId: 'different.app' }, { version: 2 }, { audience: 'not-a-client' }, { platform: 'ios' }]) {
    const f = fixture(); f.setFacts(patch);
    assert.throws(() => createNativeGoogleSdkBinding(f.admission, f.sdk, { platform: 'android', assertWindow() {} }));
  }
  const f = fixture(); assert.throws(() => createNativeGoogleSdkBinding({ runtimeId: 'a'.repeat(32), dataset: 'synthetic' }, f.sdk, { platform: 'android', assertWindow() {} }));
});

test('both platform key formats bind signed native identity, actual grants/userinfo and Drive principal before protected token commit', async () => {
  for (const platform of ['android', 'ios'] as const) {
    const f = fixture(platform); assert.equal(await f.auth.connect(true), true); assert.equal((await f.auth.admit())?.accountId, 'synthetic-subject');
    assert.ok(f.requests.some(r => r.url.endsWith('/userinfo') && r.token === 'synthetic-native-access'));
    assert.ok([...f.store.records.keys()].every(k => k.startsWith('tkmoney.provider.google-drive.candidate.v1.')));
    assert.ok(!JSON.stringify(f.auth.getSnapshot()).includes('synthetic-native-access'));
  }
});

test('native RSA capability never bypasses nonce/signature verification or publishes a stale native epoch', async () => {
  for (const fault of ['nonce', 'signature', 'epoch'] as const) {
    const f = fixture(); if (fault === 'nonce') f.setBadNonce(); if (fault === 'signature') f.setBadSignature();
    if (fault === 'epoch') { const verify = f.sdk.verifyRSA; (f.sdk as { verifyRSA: typeof verify }).verifyRSA = async (...args) => { const result = await verify(...args); f.bumpSameAccountEpoch(); return result; }; }
    assert.equal(await f.auth.connect(true), false); assert.equal(await f.auth.admit(), null);
  }
});

test('requested scopes and native scope refusal cannot substitute for actual least-privilege grants', async () => {
  for (const scopes of [[], ['openid'], [GOOGLE_DRIVE_APPDATA_SCOPE], [GOOGLE_DRIVE_APPDATA_SCOPE, 'openid', 'https://www.googleapis.com/auth/drive']]) {
    const f = fixture(); f.setScopes(scopes); assert.equal(await f.auth.connect(true), false); assert.equal(await f.auth.admit(), null);
  }
});

test('expired protected token lease invokes a genuine noninteractive native boundary; required resolution defers without interactive retry', async () => {
  const f = fixture(); assert.equal(await f.auth.connect(true), true); const account = (await f.auth.admit())!;
  f.advance(); f.setNoRefresh(); await assert.rejects(f.auth.withAccessToken(account, async () => {}));
  assert.equal(f.auth.getSnapshot().status, 'deferred');
  assert.deepEqual(f.authorizationCalls, [true, false]); assert.equal(await f.auth.admit(), null);
});

test('actual OAuth token subject mismatch refuses connection even with matching requested SDK account and scope', async () => {
  const f = fixture(); f.setPrincipal('another-subject'); assert.equal(await f.auth.connect(true), false); assert.equal(await f.auth.admit(), null);
  assert.ok(![...f.store.records.keys()].some(k => k.includes('.token.')));
});

test('native Drive transport refuses foreign endpoints and token query parameters before native dispatch', async () => {
  const f = fixture();
  for (const url of ['https://other.example/drive/v3/files', 'https://www.googleapis.com/oauth2/v3/userinfo', 'https://www.googleapis.com/drive/v3/files?access_token=synthetic', 'https://user@www.googleapis.com/drive/v3/files'])
    await assert.rejects(async () => f.binding.http.request({ method: 'POST', url, token: 'synthetic', maximumBytes: 100 }));
  assert.equal(f.requests.length, 0);
});

test('native response readback retains the same UTF-8 cap even when an injected native response violates its contract', async () => {
  const f = fixture(); (f.sdk as { request: NativeGoogleSdk['request'] }).request = async () => ({ status: 200, body: '界'.repeat(4) });
  await assert.rejects(f.binding.http.request({ method: 'GET', url: 'https://www.googleapis.com/drive/v3/files', token: 'synthetic', maximumBytes: 10 }));
});

test('suspension cancels native I/O and rejects a late response without a new foreground request', async () => {
  const f = fixture(); let release!: () => void; f.waitRequest(new Promise<void>(r => { release = r; }));
  const request = f.binding.http.request({ method: 'GET', url: 'https://www.googleapis.com/drive/v3/files', token: 'synthetic', maximumBytes: 100 });
  f.setActive(false); f.binding.suspend(); assert.equal(f.cancellations.length, 1); release(); await assert.rejects(request);
  assert.equal(f.requests.length, 0);
});

test('a queued native write carries its original epoch and cannot dispatch after same-account session replacement', async () => {
  const f = fixture(); let release!: () => void; f.waitRequest(new Promise<void>(r => { release = r; }));
  const request = f.binding.http.request({ method: 'POST', url: 'https://www.googleapis.com/upload/drive/v3/files', token: 'synthetic', body: 'synthetic encrypted fixture', maximumBytes: 100 });
  f.bumpSameAccountEpoch(); release(); await assert.rejects(request); assert.equal(f.requests.length, 0);
});

test('explicit system consent may finish after foreground resumes while ordinary inactive operations remain refused', async () => {
  const f = fixture(); let release!: () => void; f.waitAuth(new Promise<void>(r => { release = r; }));
  const authenticating = f.binding.native.authenticate({ audience: f.binding.client.audience, nonce: '1'.repeat(64), explicitConsent: true });
  f.setActive(false); f.binding.suspend(); assert.equal(f.invalidations(), 0);
  await assert.rejects(f.binding.http.request({ method: 'GET', url: 'https://www.googleapis.com/drive/v3/files', token: 'synthetic', maximumBytes: 100 }));
  let finished = false; void authenticating.then(() => { finished = true; }, () => { finished = true; });
  release(); await new Promise<void>(resolve => setImmediate(resolve)); assert.equal(finished, false);
  f.setActive(true); assert.equal((await authenticating).status, 'authenticated'); f.binding.close();
  await assert.rejects(f.binding.native.authenticate({ audience: f.binding.client.audience, nonce: '2'.repeat(64), explicitConsent: true }));
});

test('DER serialization preserves standard RSA public keys for Java/Security imports and refuses private/noncanonical/excessive keys', () => {
  for (const format of ['pkcs1', 'spki'] as const) {
    const key = createPublicKey({ key: Buffer.from(googleRsaPublicKey(jwk, format)), format: 'der', type: format });
    assert.deepEqual(key.export({ format: 'jwk' }), pair.publicKey.export({ format: 'jwk' }));
  }
  for (const value of [{ ...jwk, d: 'private-not-allowed' }, { ...jwk, n: 'AA' }, { ...jwk, n: 'x'.repeat(1500) }, { ...jwk, e: 'AA' }]) assert.throws(() => googleRsaPublicKey(value, 'pkcs1'));
});
