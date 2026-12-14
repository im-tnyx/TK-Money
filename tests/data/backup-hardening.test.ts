import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createProtectedCustody } from '../../src/data/backup/protected-custody';
import { createNativeBackupMetadata } from '../../src/platform/backup/native-backup-metadata';
import { openNativeEnrollmentHistory } from '../../src/platform/backup/native-enrollment-history';
import { MAX_BACKUP_METADATA_BYTES, fitsUtf8 } from '../../src/data/backup/byte-bounds';
import { createDurableCloudJournal } from '../../src/data/backup/durable-cloud-journal';
import { createCloudBackupCoordinator, type CloudJournal } from '../../src/data/backup/cloud-coordinator';
import { backupDigest } from '../../src/data/backup/container';
import { candidateAdmission, candidateRandom, protectedFixture, hostSqlite } from '../fixtures/backup-candidate';
const account = { provider: 'google-drive' as const, accountId: 'synthetic', connectionId: 'synthetic-connection' };
const at = '2026-12-14T00:00:00.000Z';

test('complete protected-store loss/passcode removal preserves external history and refuses key regeneration', async () => {
  const f = protectedFixture(), create = () => createProtectedCustody(candidateAdmission(), f.store, f.random);
  const first = create(), draft = await first.begin('off'); await draft.confirm(draft.code);
  const saved = new Map(f.records), manifest = [...f.records.keys()].find(name => name.endsWith('.manifest'))!;
  f.records.delete(manifest); assert.equal(await create().inspect(), 'recovery-required');
  for (const [key, value] of saved) f.records.set(key, value);
  f.records.clear(); const generated = f.generated.length, next = create();
  assert.equal(await next.inspect(), 'recovery-required'); await assert.rejects(next.begin('off'));
  assert.equal(f.generated.length, generated);
});

test('first genesis requires verified local/journal/remote inventory and confirmed installation; absent records prove no remote absence', async () => {
  for (const patch of [{ local: 'retained' }, { local: 'unavailable' }, { journal: 'retained' }, { journal: 'unavailable' },
    { remote: 'retained' }, { remote: 'unavailable' }, { installation: 'reinstall-or-new-device' }, { installation: 'unknown' }] as const) {
    const f = protectedFixture(); f.setEvidence({ installation: 'confirmed-new-synthetic', local: 'verified-empty', journal: 'verified-empty', remote: 'verified-empty', ...patch });
    const c = createProtectedCustody(candidateAdmission(), f.store, f.random);
    assert.equal(await c.inspect(), 'recovery-required'); await assert.rejects(c.begin('off')); assert.equal(f.generated.length, 0);
  }
});

test('native-shaped durable genesis guard survives all protected loss, interrupted first entropy and retained unauthenticated journal', { timeout: 5000 }, async () => {
  const db = hostSqlite(':memory:');
  try {
    const metadata = await createNativeBackupMetadata(db);
    const f = protectedFixture();
    const history = await openNativeEnrollmentHistory(db, { installation: 'confirmed-new-synthetic', localInventory: async () => 'verified-empty',
      remoteInventory: () => f.store.exclusive(async () => ({ inventory: 'verified-empty', isCurrent: () => true })) });
    assert.equal(await history.inspect(), 'first-enrollment');
    let current = true; const scoped = await openNativeEnrollmentHistory(db, { installation: 'confirmed-new-synthetic', localInventory: async () => 'verified-empty', remoteInventory: async () => ({ inventory: 'verified-empty', isCurrent: () => current }) });
    const proof = await scoped.prepare(); current = false; await assert.rejects(scoped.reserve(proof));
    const store = { ...f.store, history };
    const c = createProtectedCustody(candidateAdmission(), store, async () => { throw new Error('crash before entropy'); });
    await assert.rejects(c.begin('off')); assert.equal(await history.inspect(), 'previous-enrollment');
    assert.equal(await createProtectedCustody(candidateAdmission(), store, candidateRandom).inspect(), 'recovery-required');
    // Another fresh metadata DB has no marker but retained journal evidence; it still cannot enroll.
    const other = hostSqlite(':memory:');
    try {
      const port = await createNativeBackupMetadata(other); await port.transact(() => ({ next: 'retained signed journal, no replacement integrity root', result: null }));
      const prior = await openNativeEnrollmentHistory(other, { installation: 'confirmed-new-synthetic', localInventory: async () => 'verified-empty', remoteInventory: async () => ({ inventory: 'verified-empty', isCurrent: () => true }) });
      assert.equal(await prior.inspect(), 'recovery-required'); await assert.rejects(prior.reserve());
    } finally { await other.closeAsync(); }
    // Marker itself contains no secrets; metadata has no automatic journal genesis side effect.
    await metadata.transact(raw => { assert.equal(raw, null); return { next: 'synthetic', result: null }; });
  } finally { await db.closeAsync(); }
});

test('native-shaped SQLite enforces exact UTF-8 bounds for INSERT/UPDATE, multibyte Unicode and restart after rollback', async () => {
  const db = hostSqlite(':memory:');
  try {
    const port = await createNativeBackupMetadata(db);
    const exact = '界'.repeat(Math.floor(MAX_BACKUP_METADATA_BYTES / 3)) + 'a'.repeat(MAX_BACKUP_METADATA_BYTES % 3);
    assert.equal(Buffer.byteLength(exact), MAX_BACKUP_METADATA_BYTES); assert.equal(fitsUtf8(exact, MAX_BACKUP_METADATA_BYTES), true);
    await assert.rejects(port.transact(() => ({ next: exact + 'a', result: null })));
    await port.transact(raw => { assert.equal(raw, null); return { next: exact, result: null }; });
    await assert.rejects(port.transact(() => ({ next: exact + '界', result: null })));
    const reopened = await createNativeBackupMetadata(db);
    await reopened.transact(raw => { assert.equal(raw, exact); return { next: 'valid after rollback', result: null }; });
    assert.equal(fitsUtf8('🙂', 4), true); assert.equal(fitsUtf8('🙂', 3), false);
    assert.equal(fitsUtf8('\ud800', 3), true);
  } finally { await db.closeAsync(); }
});

for (const fault of ['filesystem', 'encryption', 'advance-before', 'advance-after', 'begin-before', 'begin-after'] as const)
  test(`actual durable journal preserves pre/post upload authority after ${fault} failure and fenced restart`, async () => {
    const db = hostSqlite(':memory:');
    try {
      const metadata = await createNativeBackupMetadata(db);
      const m = createDurableCloudJournal(candidateAdmission(), metadata, work => work(new Uint8Array(32).fill(20)));
      await m.initializeVerifiedEmpty(); const owner = await m.fenceRuntime(); let uploaded = 0;
      const journal: CloudJournal = { ...owner.journal,
        async advance(before, next) {
          if (fault === 'advance-before') throw new Error('before CAS');
          await owner.journal.advance(before, next); if (fault === 'advance-after') throw new Error('lost CAS response');
        },
        async beginUpload(before, kind) {
          if (fault === 'begin-before') throw new Error('no boundary');
          const next = await owner.journal.beginUpload(before, kind); if (fault === 'begin-after') throw new Error('lost begin response'); return next;
        },
      };
      const content = 'synthetic encrypted fixture', image = { id: '2'.repeat(32), createdAt: at, content, digest: backupDigest(content), verifyRemote: async () => {} };
      const coordinator = createCloudBackupCoordinator({ platform: 'android', journal, scheduledDue: async () => false, admit: async () => account,
        operationId: async () => '1'.repeat(32), createEncrypted: async () => { if (['filesystem', 'encryption'].includes(fault)) throw new Error('synthetic'); return image; },
        loadEncrypted: async () => image, uploadOnce: async () => { uploaded++; return 'remote'; }, findRemote: async () => null, readRemote: async () => content, now: () => at });
      assert.equal(await coordinator.manual(), false); assert.equal(uploaded, 0);
      let pending = (await owner.journal.pending())!;
      assert.equal(pending.phase, fault === 'begin-after' ? 'uncertain' : ['filesystem', 'encryption', 'advance-before'].includes(fault) ? 'claimed' : 'prepared');
      if (fault === 'filesystem') {
        // Emulate the authenticated legacy catch-handler record from the reviewed defect, without weakening new transitions.
        await metadata.transact(raw => { const envelope = JSON.parse(raw!), state = JSON.parse(envelope.body); state.pending.phase = 'uncertain';
          const body = JSON.stringify(state), tag = bytesToHex(hmac(sha256, new Uint8Array(32).fill(20), utf8ToBytes('tkmoney-backup-journal-v1\n' + body)));
          return { next: JSON.stringify({ version: 1, body, tag }), result: null }; });
        pending = (await owner.journal.pending())!; assert.equal(pending.artifactId, null);
      }
      const next = await m.fenceRuntime(); const released = await next.journal.recoverInactiveBeforeUpload(pending);
      assert.equal(released, fault !== 'begin-after');
      if (released) assert.equal(await next.journal.claim({ ...pending, operationId: '3'.repeat(32), phase: 'claimed', artifactId: null, digest: null, createdAt: null, remoteId: null }), true);
      else await assert.rejects(next.journal.abandonBeforeUpload(pending));
    } finally { await db.closeAsync(); }
  });
