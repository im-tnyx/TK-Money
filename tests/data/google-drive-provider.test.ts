import assert from 'node:assert/strict';
import test from 'node:test';
import { createDurableCloudJournal } from '../../src/data/backup/durable-cloud-journal';
import { createGoogleDriveAuthorization, GOOGLE_DRIVE_APPDATA_SCOPE } from '../../src/data/backup/google-drive-authorization';
import { createGoogleDriveBackupCandidate } from '../../src/data/backup/google-drive-candidate';
import { verifyGoogleDriveAccess, createGoogleDriveProvider, DriveProviderError } from '../../src/data/backup/google-drive-provider';
import { createNativeBackupMetadata } from '../../src/platform/backup/native-backup-metadata';
import { createFetchDriveHttp } from '../../src/platform/backup/google-drive-http';
import { sealV2Backup, openV2Backup } from '../../src/data/backup/v2-container';
import { decodeRecoveryCode } from '../../src/data/backup/v2-recovery';
import { inspectV2StructureForReview } from '../../src/data/backup/v2-contract';
import { backupDigest, sealBackup } from '../../src/data/backup/container';
import { MAX_V2_CONTAINER_BYTES } from '../../src/data/backup/v2-contract';
import { candidateAdmission, candidateRandom, protectedFixture, hostSqlite } from '../fixtures/backup-candidate';
import { driveImage, fakeDrive } from '../fixtures/google-drive-candidate';
import type { VerifiedLocalArtifact } from '../../src/data/backup/cloud-coordinator';
const now = '2026-12-14T00:00:00.000Z';
async function setup(artifact: VerifiedLocalArtifact) {
  let currentAccount = 'synthetic-subject', badConfiguration = false;
  const drive = fakeDrive(), f = protectedFixture(), database = hostSqlite(':memory:');
  const manager = createDurableCloudJournal(candidateAdmission(), await createNativeBackupMetadata(database), work => work(new Uint8Array(32).fill(20)));
  await manager.initializeVerifiedEmpty(); const runtime = await manager.fenceRuntime();
  const authorization = createGoogleDriveAuthorization(candidateAdmission(), f.store, {
    client: { platform: 'android', audience: 'synthetic-audience.apps.googleusercontent.com', nativeClientId: 'synthetic-native.apps.googleusercontent.com' },
    random: candidateRandom, now: () => Date.parse(now), verifyIdentity: async () => ({ accountId: 'synthetic-subject' }),
    verifyDrive: token => verifyGoogleDriveAccess(drive.http, token),
    native: { configuration: () => ({ platform: 'android', audience: 'synthetic-audience.apps.googleusercontent.com', nativeClientId: 'synthetic-native.apps.googleusercontent.com', applicationId: badConfiguration ? 'different.app' : 'com.tanik' }), currentAccount: () => currentAccount, authenticate: async () => ({ status: 'authenticated', idToken: 'synthetic-id-token' }),
      authorizeDrive: async () => ({ accountId: 'synthetic-subject', accessToken: 'synthetic-token', grantedScopes: [GOOGLE_DRIVE_APPDATA_SCOPE], expiresAt: Date.parse(now) + 3_600_000 }),
      signOut: async () => {}, revokeAccess: async () => {} },
  });
  assert.equal(await authorization.connect(true), true);
  let operation = 0;
  const factory = (journal = runtime.journal, create?: () => Promise<VerifiedLocalArtifact>) => createGoogleDriveBackupCandidate(candidateAdmission(), {
    platform: 'android', http: drive.http, authorization, journal, createEncrypted: create ?? (async () => artifact), loadEncrypted: async () => artifact,
    operationId: async () => (++operation).toString(16).padStart(32, '0'), recoverableCustody: async () => true, scheduledDue: async () => false, now: () => now,
  });
  return { drive, manager, runtime, authorization, factory, database, f, setAccount(value: string) { currentAccount = value; }, setBadConfiguration() { badConfiguration = true; } };
}

test('real v2 encrypted artifact + durable coordinator reserves remote ID before effect and authenticates remote bytes before account receipt', async () => driveImage(async ({ artifact, payload, code }) => {
  const h = await setup(artifact);
  try {
    const { coordinator, provider } = h.factory(); assert.equal(await coordinator.scheduled(), false); assert.equal(await coordinator.manual(), true);
    const receipt = coordinator.getSnapshot().receipt!; assert.equal(receipt.remoteId, 'synthetic-remote-1'); assert.equal(receipt.digest, artifact.digest);
    assert.deepEqual(h.drive.counts(), { ids: 1, uploads: 1 }); assert.equal(await h.runtime.journal.pending(), null);
    const upload = h.drive.requests.find(r => r.method === 'POST')!;
    assert.ok(upload.url.includes('uploadType=multipart')); assert.ok(upload.body!.includes(artifact.content));
    assert.ok(!upload.body!.includes('ledger_events') && !upload.body!.includes(code));
    const account = (await h.authorization.admit())!;
    assert.deepEqual(await provider.prepareRecovery(account, receipt.remoteId, { kind: 'recovery-code', code }), payload);
    assert.equal(payload.database.accountCount, 7);
    await assert.rejects(provider.uploadOnce(account, '1'.repeat(32), artifact, receipt.remoteId));
    assert.equal(h.drive.counts().uploads, 1); // No pending ownership means no repeat HTTP create.
    const stored = h.drive.objects.get(receipt.remoteId)!; stored.metadata.size = String(MAX_V2_CONTAINER_BYTES + 1);
    const downloads = h.drive.requests.filter(r => r.url.includes('alt=media')).length;
    await assert.rejects(provider.readRemote(account, receipt.remoteId));
    assert.equal(h.drive.requests.filter(r => r.url.includes('alt=media')).length, downloads);

  } finally { await h.database.closeAsync(); }
}));

for (const fault of ['lost', '409'] as const) test(`${fault} create response reconciles exact reserved ID after restart/account reconnect without another upload`, async () => driveImage(async ({ artifact }) => {
  const h = await setup(artifact);
  try {
    if (fault === 'lost') h.drive.setLost(true); else h.drive.setStatus(409);
    const first = h.factory(); assert.equal(await first.coordinator.manual(), false);
    const pending = (await h.runtime.journal.pending())!; assert.equal(pending.phase, 'uncertain'); assert.equal(pending.remoteId, 'synthetic-remote-1');
    assert.equal(h.drive.counts().uploads, 1);
    // New runtime fences the old writer; a verified reconnect may use a new connection ID for the same Google subject.
    assert.equal(await h.authorization.connect(true), true); const next = await h.manager.fenceRuntime();
    const resumed = h.factory(next.journal); assert.equal(await resumed.coordinator.reconcile(), true);
    assert.equal(h.drive.counts().uploads, 1); assert.equal(resumed.coordinator.getSnapshot().receipt?.remoteId, pending.remoteId);
    assert.equal(await next.journal.pending(), null);
  } finally { await h.database.closeAsync(); }
}));

test('remote tampering, digest mismatch and cross-account Drive principal cannot produce a cloud receipt', async () => driveImage(async ({ artifact }) => {
  for (const scenario of ['tamper', 'digest', 'account'] as const) {
    const h = await setup(artifact);
    try {
      if (scenario === 'tamper') h.drive.setTamper(true); if (scenario === 'account') h.drive.setPermission('different-user');
      const candidate = h.factory();
      if (scenario === 'digest') {
        const account = (await h.authorization.admit())!;
        await assert.rejects(candidate.provider.reserveRemote(account, '1'.repeat(32), { ...artifact, digest: 'f'.repeat(64) }));
        assert.equal(h.drive.counts().ids, 0);
      } else { assert.equal(await candidate.coordinator.manual(), false); assert.equal(candidate.coordinator.getSnapshot().receipt, null); }
    } finally { await h.database.closeAsync(); }
  }
}));

test('rate limit, quota, server and expired-session failures retain exact uncertain reservation without retries', async () => driveImage(async ({ artifact }) => {
  for (const status of [429, 403, 500, 410, 401]) {
    const h = await setup(artifact);
    try {
      h.drive.setStatus(status); const c = h.factory(); assert.equal(await c.coordinator.manual(), false);
      assert.equal((await h.runtime.journal.pending())?.remoteId, 'synthetic-remote-1');
      assert.equal(h.drive.counts().uploads, 1); assert.equal(c.coordinator.getSnapshot().receipt, null);
    } finally { await h.database.closeAsync(); }
  }
}));

test('read-only paginated appData inventory includes retained v1 and opens original password backup without destructive Restore', async () => driveImage(async ({ artifact, payload }) => {
  const h = await setup(artifact);
  try {
    const c = h.factory(); assert.equal(await c.coordinator.manual(), true);
    const password = 'synthetic original v1 password', v1 = await sealBackup(payload, password, candidateRandom);
    h.drive.objects.set('retained-v1', { content: v1, metadata: { id: 'retained-v1', name: 'retained.tkmoneybackup', size: String(v1.length),
      mimeType: 'application/octet-stream', spaces: ['appDataFolder'], trashed: false, appProperties: { version: '1' } } });
    h.drive.setPageSize(1); const account = (await h.authorization.admit())!, inventory = await c.provider.listInventory(account);
    assert.equal(inventory.length, 2); assert.equal(inventory[1].versionHint, 'v1');
    const malformed = createGoogleDriveProvider(candidateAdmission(), { credentials: h.authorization, pending: h.runtime.journal.pending,
      http: { request: async request => new URL(request.url).pathname.endsWith('/files')
        ? { status: 200, body: JSON.stringify({ files: [], nextPageToken: 0 }) } : h.drive.http.request(request) } });
    await assert.rejects(malformed.listInventory(account)); // Malformed pagination is unavailable, never empty inventory.

    assert.deepEqual(await c.provider.prepareRecovery(account, 'retained-v1', { kind: 'password', password }), payload);
    await assert.rejects(c.provider.prepareRecovery(account, 'retained-v1', { kind: 'password', password: 'synthetic wrong password' }));
    assert.ok(h.drive.requests.every(r => r.method === 'GET' || r.url.includes('uploadType=multipart')));
  } finally { await h.database.closeAsync(); }
}));

test('unverified remote inventory blocks genesis; a new installation discovers retained backups before attempting replacement keys', async () => driveImage(async ({ artifact }) => {
  const h = await setup(artifact);
  try {
    const c = h.factory(); await c.coordinator.manual(); const account = (await h.authorization.admit())!;
    const inventory = await c.provider.listInventory(account), fresh = protectedFixture();
    fresh.setEvidence({ installation: 'reinstall-or-new-device', local: 'verified-empty', journal: 'verified-empty', remote: inventory.length ? 'retained' : 'verified-empty' });
    const { createProtectedCustody } = await import('../../src/data/backup/protected-custody');
    const custody = createProtectedCustody(candidateAdmission(), fresh.store, fresh.random);
    assert.equal(await custody.inspect(), 'recovery-required'); await assert.rejects(custody.begin('off')); assert.equal(fresh.generated.length, 0);
  } finally { await h.database.closeAsync(); }
}));

test('fetch adapter refuses redirects/foreign hosts and enforces declared/streamed UTF-8 download bounds without response.text fallback', async () => {
  const requests: RequestInit[] = [];
  const http = createFetchDriveHttp((async (_url, options) => {
    requests.push(options!); return new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('界界')); controller.close(); } }));
  }) as typeof fetch);
  const request = { method: 'GET' as const, url: 'https://www.googleapis.com/drive/v3/files/synthetic?alt=media', token: 'synthetic-token', maximumBytes: 6 };
  assert.equal((await http.request(request)).body, '界界'); assert.equal(requests[0].redirect, 'error');
  await assert.rejects(http.request({ ...request, maximumBytes: 5 }));
  await assert.rejects(http.request({ ...request, url: 'https://example.invalid/drive/v3/files/synthetic' }));
  const declared = createFetchDriveHttp((async () => new Response('x', { headers: { 'Content-Length': String(MAX_V2_CONTAINER_BYTES + 1) } })) as typeof fetch);
  await assert.rejects(declared.request({ ...request, maximumBytes: MAX_V2_CONTAINER_BYTES }));
  assert.ok(!request.url.includes(request.token));
});


test('competing durable coordinator generations suppress the fenced writer before provider effects', async () => driveImage(async ({ artifact }) => {
  const h = await setup(artifact);
  try {
    let entered!: () => void, release!: () => void;
    const signal = new Promise<void>(r => { entered = r; }), wait = new Promise<void>(r => { release = r; });
    const old = h.factory(h.runtime.journal, async () => { entered(); await wait; return artifact; });
    const running = old.coordinator.manual(); await signal;
    const current = await h.manager.fenceRuntime(), next = h.factory(current.journal);
    assert.equal(await next.coordinator.reconcile(), false); assert.equal(await next.coordinator.manual(), true);
    release(); assert.equal(await running, false); assert.equal(h.drive.counts().uploads, 1);
  } finally { await h.database.closeAsync(); }
}));

for (const stage of ['reservation', 'begin'] as const) test(`lost ${stage} durable response cannot start a second remote object`, async () => driveImage(async ({ artifact }) => {
  const h = await setup(artifact);
  try {
    const wrapped = { ...h.runtime.journal,
      async advance(before: Parameters<typeof h.runtime.journal.advance>[0], next: Parameters<typeof h.runtime.journal.advance>[1]) {
        await h.runtime.journal.advance(before, next); if (stage === 'reservation' && next.phase === 'reserved') throw new Error('lost reservation CAS response');
      },
      async beginUpload(before: Parameters<typeof h.runtime.journal.beginUpload>[0], kind: 'manual' | 'scheduled') {
        const next = await h.runtime.journal.beginUpload(before, kind); if (stage === 'begin') throw new Error('lost begin response'); return next;
      },
    };
    assert.equal(await h.factory(wrapped).coordinator.manual(), false); assert.equal(h.drive.counts().uploads, 0);
    const pending = (await h.runtime.journal.pending())!; assert.equal(pending.remoteId, 'synthetic-remote-1');
    const current = await h.manager.fenceRuntime();
    assert.equal(await current.journal.recoverInactiveBeforeUpload(pending), stage === 'reservation');
    if (stage === 'begin') { assert.equal(await h.factory(current.journal).coordinator.reconcile(), false); assert.equal(h.drive.counts().ids, 1); }
  } finally { await h.database.closeAsync(); }
}));

test('large encrypted artifact uses one bounded resumable session and one media PUT with only remote identity persisted', async () => driveImage(async ({ payload, code }) => {
  const large = { ...payload, preferences: payload.preferences.map(([key, value], index) => [key, index ? value : 'x'.repeat(3 * 1024 * 1024)] as const) };
  const root = decodeRecoveryCode(code), device = await candidateRandom(32); let content: string;
  try { content = await sealV2Backup(large, 'off', { device: { keyId: '1'.repeat(32), root: device }, recovery: { root } }, candidateRandom); }
  finally { root.fill(0); device.fill(0); }
  const artifact = { id: inspectV2StructureForReview(content).header.backupId, createdAt: payload.createdAt, content, digest: backupDigest(content),
    verifyRemote: async (raw: string) => { assert.deepEqual(await openV2Backup(raw, { kind: 'recovery-code', code }), large); } };
  const h = await setup(artifact);
  try {
    assert.equal(await h.factory().coordinator.manual(), true); assert.equal(h.drive.counts().uploads, 1);
    assert.equal(h.drive.requests.filter(r => r.method === 'POST' && r.url.includes('uploadType=resumable')).length, 1);
    assert.equal(h.drive.requests.filter(r => r.method === 'PUT').length, 1);
    const latest = await h.runtime.journal.latest((await h.authorization.admit())!); assert.ok(latest);
    assert.ok(!JSON.stringify(latest).includes('upload_id') && !JSON.stringify(latest).includes('synthetic-token'));
  } finally { await h.database.closeAsync(); }
}));


for (const effect of ['POST', 'PUT'] as const) test(`delayed principal probe blocks ${effect} after disconnect, account switch or native reconfiguration`, async () => driveImage(async ({ artifact: original, payload, code }) => {
  let artifact = original;
  if (effect === 'PUT') {
    const image = { ...payload, preferences: payload.preferences.map(([key, value], index) => [key, index ? value : 'x'.repeat(3 * 1024 * 1024)] as const) };
    const root = decodeRecoveryCode(code), device = await candidateRandom(32); let content: string;
    try { content = await sealV2Backup(image, 'off', { device: { keyId: '1'.repeat(32), root: device }, recovery: { root } }, candidateRandom); }
    finally { root.fill(0); device.fill(0); }
    artifact = { id: inspectV2StructureForReview(content).header.backupId, createdAt: image.createdAt, content, digest: backupDigest(content),
      verifyRemote: async (raw: string) => { assert.deepEqual(await openV2Backup(raw, { kind: 'recovery-code', code }), image); } };
  }
  for (const invalidation of ['disconnect', 'account', 'configuration'] as const) {
    const h = await setup(artifact);
    try {
      const transport = h.drive.http.request; let entered!: () => void, release!: () => void, paused = false;
      const signal = new Promise<void>(r => { entered = r; }), waiting = new Promise<void>(r => { release = r; });
      (h.drive.http as { request: typeof transport }).request = async request => {
        const response = await transport(request);
        if (!paused && new URL(request.url).pathname.endsWith('/about') &&
          (await h.runtime.journal.pending())?.phase === 'uploading' && (effect === 'POST' || h.drive.requests.some(r => r.url.includes('uploadType=resumable')))) {
          paused = true; entered(); await waiting;
        }
        return response;
      };
      const candidate = h.factory(), running = candidate.coordinator.manual(); await signal;
      let disconnected: Promise<boolean> | undefined;
      if (invalidation === 'disconnect') { disconnected = h.authorization.disconnect(); assert.equal(h.authorization.getSnapshot().connection, null); }
      else if (invalidation === 'account') h.setAccount('different-subject'); else h.setBadConfiguration();
      release(); assert.equal(await running, false); if (disconnected) assert.equal(await disconnected, true);
      assert.equal(h.drive.counts().uploads, 0); assert.equal(h.drive.requests.filter(r => r.method === effect).length, 0);
      assert.equal(candidate.coordinator.getSnapshot().receipt, null);
      assert.equal((await h.runtime.journal.pending())?.phase, 'uncertain'); // Durable boundary stays conservative; no new media write.
    } finally { await h.database.closeAsync(); }
  }
}));
