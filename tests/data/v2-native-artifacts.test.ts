import assert from 'node:assert/strict';
import test from 'node:test';
import { createDevelopmentV2Artifacts, captureDevelopmentBackupPayload } from '../../src/data/backup/v2-artifacts';
import { createProtectedCustody } from '../../src/data/backup/protected-custody';
import { makeBackupPayload, backupDigest } from '../../src/data/backup/container';
import { openV2Backup, sealV2Backup } from '../../src/data/backup/v2-container';
import { MAX_BACKUP_BYTES } from '../../src/data/backup/snapshot';
import { inspectV2StructureForReview } from '../../src/data/backup/v2-contract';
import type { BackupFiles } from '../../src/data/backup/artifacts';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { createSharedV11ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { fixture, seedSix, driver, rows, at } from '../fixtures/data-backup-financial';
import { candidateAdmission, candidateRandom, protectedFixture } from '../fixtures/backup-candidate';

function files(fault: 'none' | 'incomplete' | 'final' | 'move' = 'none') {
  const events: string[] = [], temporary = new Map<string, string>(), final = new Map<string, string>();
  const port: BackupFiles = {
    list: async () => [],
    async create(id, value) { assert.ok(!temporary.has(id) && !final.has(id)); events.push('write:start'); await Promise.resolve(); temporary.set(id, value); events.push('write:end'); },
    async read(id, stage) { events.push('read:' + stage); const value = (stage === 'final' ? final : temporary).get(id)!; return fault === stage ? value.slice(0, -5) : value; },
    async finalize(id) { events.push('move'); assert.ok(!final.has(id)); final.set(id, temporary.get(id)!); temporary.delete(id); if (fault === 'move') throw new Error('lost move response'); },
  };
  return { port, events, temporary, final };
}
const preferences = BACKUP_PREFERENCE_KEYS.map((key, i) => [key, i % 2 ? null : '{  "synthetic":true }'] as const);

test('protected Off/On enrollment integrates the existing verified artifact lifecycle, exact V11 capture and portable recovery', async () => fixture(async path => {
  await seedSix(path); const prior = rows(path);
  const financial = createSharedV11ReminderOwner(async () => driver(path));
  try {
    await financial.initialize();
    let ownedCapture = false;
    const payload = await captureDevelopmentBackupPayload({ async captureBackup(work) {
      assert.equal(ownedCapture, false); ownedCapture = true;
      try { return await work(() => financial.captureBackup()); } finally { ownedCapture = false; }
    } }, work => work(preferences), () => assert.equal(ownedCapture, false), () => at);
    const f = protectedFixture(), custody = createProtectedCustody(candidateAdmission(), f.store, f.random), draft = await custody.begin('off');
    const recoveryCode = draft.code; await draft.confirm(recoveryCode);
    const artifacts = files(), factory = createDevelopmentV2Artifacts(candidateAdmission(), artifacts.port,
      work => custody.withKeys(roots => work(roots)), candidateRandom);
    const old = await factory.create('8'.repeat(32), async () => payload);
    assert.deepEqual(artifacts.events.slice(0, 5), ['write:start', 'write:end', 'read:incomplete', 'move', 'read:final']);
    assert.equal(inspectV2StructureForReview(old.content).header.backupId, old.id);
    assert.equal(old.digest, backupDigest(old.content));
    assert.deepEqual(await openV2Backup(old.content, { kind: 'recovery-code', code: recoveryCode }), payload);
    await old.verifyRemote(old.content); await assert.rejects(old.verifyRemote(old.content + ' '));
    // Password enrollment/change and Off append generations. Existing external recovery/DVK/integrity stay stable.
    const first = 'synthetic password first words', second = 'synthetic password second words';
    await custody.changeMode('on', first);
    const on = await factory.create('9'.repeat(32), async () => payload);
    assert.deepEqual(await openV2Backup(on.content, { kind: 'password', password: first }), payload);
    await custody.changeMode('on', second); await custody.changeMode('off');
    assert.deepEqual(await openV2Backup(on.content, { kind: 'password', password: first }), payload);
    assert.deepEqual(await openV2Backup(on.content, { kind: 'recovery-code', code: recoveryCode }), payload);
    await old.verifyRemote(old.content); await on.verifyRemote(on.content);
    const restart = createProtectedCustody(candidateAdmission(), f.store, f.random); assert.equal(await restart.inspect(), 'ready');
    const reloaded = createDevelopmentV2Artifacts(candidateAdmission(), artifacts.port, work => restart.withKeys(roots => work(roots)), candidateRandom);
    const retained = await reloaded.load(old.id); assert.equal(retained.content, old.content); await retained.verifyRemote(old.content);
    const corrupt = artifacts.final.get(old.id)!; artifacts.final.set(old.id, corrupt.slice(0, -1));
    await assert.rejects(reloaded.load(old.id)); artifacts.final.set(old.id, corrupt);
    assert.equal(await restart.inspect(), 'ready');
    artifacts.final.set('f'.repeat(32), old.content); await assert.rejects(reloaded.load('f'.repeat(32)));
    await assert.rejects(openV2Backup(on.content, { kind: 'password', password: second }));
    assert.deepEqual(rows(path), prior); assert.deepEqual(payload.preferences, preferences);
    assert.equal(payload.database.accountCount, 7);
    assert.ok([...f.records.keys()].filter(k => k.endsWith('.manifest')).length >= 4);
    // Oversized UTF-8 JSON refuses before allocating an encryption payload or requesting DEK/nonce randomness.
    await custody.withKeys(async roots => {
      let randomCalls = 0;
      const oversized = { ...payload, preferences: payload.preferences.map(([key, value], i) =>
        [key, i === 0 ? 'x'.repeat(MAX_BACKUP_BYTES + 1) : value] as const) };
      await assert.rejects(sealV2Backup(oversized, 'off', roots, async size => { randomCalls++; return candidateRandom(size); }));
      assert.equal(randomCalls, 0);
    });
  } finally { await financial.close(); }
}));

for (const fault of ['incomplete', 'final', 'move'] as const) test(`v2 ${fault} failure cannot return a verified artifact or retry finalization`, async () => fixture(async path => {
  const financial = createSharedV11ReminderOwner(async () => driver(path));
  try {
    await financial.initialize(); const payload = makeBackupPayload(await financial.captureBackup(), preferences, at);
    const f = protectedFixture(), custody = createProtectedCustody(candidateAdmission(), f.store, f.random), draft = await custody.begin('off'); await draft.confirm(draft.code);
    const native = files(fault), factory = createDevelopmentV2Artifacts(candidateAdmission(), native.port,
      work => custody.withKeys(roots => work(roots)), candidateRandom);
    await assert.rejects(factory.create('8'.repeat(32), async () => payload));
    assert.equal(native.events.filter(e => e === 'move').length, fault === 'incomplete' ? 0 : 1);
  } finally { await financial.close(); }
}));
