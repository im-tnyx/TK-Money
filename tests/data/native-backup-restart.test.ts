import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProtectedCustody } from '../../src/data/backup/protected-custody';
import { createDurableCloudJournal } from '../../src/data/backup/durable-cloud-journal';
import { createDevelopmentV2Artifacts } from '../../src/data/backup/v2-artifacts';
import { createGoogleDriveBackupCandidate } from '../../src/data/backup/google-drive-candidate';
import { createGoogleDriveAuthorization, GOOGLE_DRIVE_APPDATA_SCOPE } from '../../src/data/backup/google-drive-authorization';
import { verifyGoogleDriveAccess } from '../../src/data/backup/google-drive-provider';
import type { BackupFiles } from '../../src/data/backup/artifacts';
import { withNativeBackupKeys } from '../../src/platform/backup/native-backup-keys';
import { createNativeBackupMetadata } from '../../src/platform/backup/native-backup-metadata';
import { candidateAdmission, candidateRandom, protectedFixture, hostSqlite } from '../fixtures/backup-candidate';
import { driveImage, fakeDrive } from '../fixtures/google-drive-candidate';
const now = '2026-12-14T00:00:00.000Z';

function retainedFiles(): BackupFiles {
  const temporary = new Map<string, string>(), final = new Map<string, string>();
  return { list: async () => [],
    async create(id, content) { assert.ok(!temporary.has(id) && !final.has(id)); temporary.set(id, content); },
    async finalize(id) { assert.ok(!final.has(id)); final.set(id, temporary.get(id)!); temporary.delete(id); },
    async read(id, stage) { const content = (stage === 'final' ? final : temporary).get(id); assert.ok(content); return content; } };
}

test('retained Off/On custody reopens a pending lost upload, resumes invalidated artifact/journal access and admits manual backup', { timeout: 30000 }, async () => driveImage(async ({ payload }) => {
  for (const mode of ['off', 'on'] as const) {
    const directory = mkdtempSync(join(tmpdir(), 'tk-native-restart-')), path = join(directory, 'journal.db');
    const f = protectedFixture(), admission = candidateAdmission(), files = retainedFiles(), drive = fakeDrive();
    let custody = createProtectedCustody(admission, f.store, f.random), database = hostSqlite(path), operation = 0, captures = 0;
    const enrollment = await custody.begin(mode, mode === 'on' ? 'synthetic original password several words' : undefined);
    const code = enrollment.code; assert.equal(await enrollment.confirm(code), true);
    const roots = new Map(f.records), generated = f.generated.length;
    async function open() {
      // Same shared key boundary used by the native candidate's journal AND artifacts.
      const current = custody;
      const artifacts = createDevelopmentV2Artifacts(admission, files, work => withNativeBackupKeys(current, f.store.assertWindow, roots => work(roots)), candidateRandom);
      const manager = createDurableCloudJournal(admission, await createNativeBackupMetadata(database),
        work => withNativeBackupKeys(current, f.store.assertWindow, (_roots, integrity) => work(integrity)));
      const authorization = createGoogleDriveAuthorization(admission, f.store, {
        client: { platform: 'android', audience: 'synthetic-audience.apps.googleusercontent.com', nativeClientId: 'synthetic-native.apps.googleusercontent.com' },
        now: () => Date.parse(now), random: candidateRandom, verifyIdentity: async () => ({ accountId: 'synthetic-subject' }),
        verifyDrive: token => verifyGoogleDriveAccess(drive.http, token), native: {
          configuration: () => ({ platform: 'android', audience: 'synthetic-audience.apps.googleusercontent.com', nativeClientId: 'synthetic-native.apps.googleusercontent.com', applicationId: 'com.tanik' }),
          currentAccount: () => 'synthetic-subject', authenticate: async () => ({ status: 'authenticated', idToken: 'synthetic-id-token' }),
          authorizeDrive: async () => ({ accountId: 'synthetic-subject', accessToken: 'synthetic-token', grantedScopes: [GOOGLE_DRIVE_APPDATA_SCOPE], expiresAt: Date.parse(now) + 3600000 }),
          signOut: async () => {}, revokeAccess: async () => {},
        },
      });
      assert.equal(await authorization.connect(true), true);
      return { manager, artifacts, authorization, async cloud() {
        const runtime = await manager.fenceRuntime();
        const cloud = createGoogleDriveBackupCandidate(admission, { platform: 'android', journal: runtime.journal, authorization, http: drive.http,
          createEncrypted: id => artifacts.create(id, async () => { captures++; return payload; }), loadEncrypted: artifacts.load,
          operationId: async () => (++operation).toString(16).padStart(32, '0'), recoverableCustody: async () => await current.inspect() === 'ready',
          scheduledDue: async () => false, now: () => now });
        return { ...cloud, journal: runtime.journal };
      } };
    }
    try {
      const first = await open(); await first.manager.initializeVerifiedEmpty(); const original = await first.cloud();
      drive.setLost(true); assert.equal(await original.coordinator.manual(), false);
      const pending = (await original.journal.pending())!; assert.equal(pending.phase, 'uncertain'); assert.ok(pending.artifactId);
      assert.equal(captures, 1); assert.equal(drive.counts().uploads, 1);
      first.authorization.invalidate(); custody.invalidate(); await database.closeAsync();
      database = hostSqlite(path); custody = createProtectedCustody(admission, f.store, f.random);
      assert.equal(custody.getSnapshot().phase, 'unconfigured');
      const restarted = await open(), resumed = await restarted.cloud(); // First fence rehydrates existing keys.
      assert.equal(custody.getSnapshot().phase, 'ready'); assert.deepEqual(await resumed.journal.pending(), pending);
      // A cached coordinator also survives foreground invalidation before its journal-first reconciliation.
      custody.invalidate(); assert.equal(await resumed.coordinator.reconcile(), true);
      assert.equal(captures, 1); assert.equal(drive.counts().uploads, 1);
      const receipt = resumed.coordinator.getSnapshot().receipt!; assert.equal(receipt.remoteId, pending.remoteId);
      assert.equal(await resumed.journal.pending(), null);
      assert.deepEqual(await resumed.provider.prepareRecovery((await restarted.authorization.admit())!, receipt.remoteId, { kind: 'recovery-code', code }), payload);
      // Retained artifact access works independently before another cloud operation too.
      custody.invalidate(); const loaded = await restarted.artifacts.load(receipt.artifactId); await loaded.verifyRemote(loaded.content);
      drive.setLost(false); assert.equal(await resumed.coordinator.manual(), true); assert.equal(captures, 2);
      assert.equal(await resumed.coordinator.scheduled(), false); // Auto Off still does not block manual.
      assert.equal(f.generated.length, generated); for (const [name, value] of roots) assert.equal(f.records.get(name), value);
    } finally { await database.closeAsync(); rmSync(directory, { recursive: true, force: true }); }
  }
}));

test('fresh, missing, corrupt, lost or locked custody cannot fence or initialize a journal or replace roots', async () => {
  for (const failure of ['fresh', 'missing', 'corrupt', 'lost', 'locked'] as const) {
    const f = protectedFixture(), admission = candidateAdmission(), database = hostSqlite(':memory:');
    let custody = createProtectedCustody(admission, f.store, f.random);
    const storage = await createNativeBackupMetadata(database);
    const manager = () => createDurableCloudJournal(admission, storage, work => withNativeBackupKeys(custody, f.store.assertWindow, (_roots, key) => work(key)));
    try {
      if (failure !== 'fresh') {
        const draft = await custody.begin('off'); assert.equal(await draft.confirm(draft.code), true); await manager().initializeVerifiedEmpty();
        const device = [...f.records.keys()].find(k => k.endsWith('.device'))!;
        if (failure === 'missing') f.records.delete(device);
        if (failure === 'corrupt') f.records.set(device, '{');
        if (failure === 'lost') f.records.clear();
        if (failure === 'locked') f.setLocked(true);
      }
      custody = createProtectedCustody(admission, f.store, f.random);
      const before = await database.getFirstAsync('SELECT value FROM backup_candidate_state WHERE id = 1'), records = [...f.records], generated = f.generated.length;
      await assert.rejects(manager().fenceRuntime()); await assert.rejects(manager().initializeVerifiedEmpty());
      assert.deepEqual(await database.getFirstAsync('SELECT value FROM backup_candidate_state WHERE id = 1'), before);
      assert.deepEqual([...f.records], records); assert.equal(f.generated.length, generated);
    } finally { await database.closeAsync(); }
  }
});

test('native key access rechecks the owner window after inspection and before publishing a borrowed-key result', async () => {
  for (const stage of ['inspect', 'work'] as const) {
    const f = protectedFixture(), custody = createProtectedCustody(candidateAdmission(), f.store, f.random), draft = await custody.begin('off');
    assert.equal(await draft.confirm(draft.code), true); let active = true, used = false, borrowed: Uint8Array | undefined;
    const checked = { ...custody, async inspect() { const phase = await custody.inspect(); if (stage === 'inspect') active = false; return phase; } };
    await assert.rejects(withNativeBackupKeys(checked, () => assert.equal(active, true), async roots => {
      used = true; borrowed = roots.device.root; active = false; return 'stale';
    }));
    assert.equal(used, stage === 'work'); if (borrowed) assert.ok(borrowed.every(value => value === 0));
  }
});
