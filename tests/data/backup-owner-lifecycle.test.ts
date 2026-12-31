import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackupOwnerLifecycle } from '../../src/data/backup/owner-lifecycle';
import { BACKUP_LIFECYCLE_KEY, completeResetStatusEligible, unknownBackupStatus,
  type BackupLifecycleObservation } from '../../src/data/maintenance/backup-lifecycle-status';
import { createPreferenceAdmission } from '../../src/data/preferences/preference-admission';
const identity = { installationId: 'a'.repeat(32), databaseId: 'b'.repeat(32) };
const absent = (): BackupLifecycleObservation => ({ provider: 'VERIFIED_ABSENT', backupObligations: 'VERIFIED_ABSENT',
  recoveryObligations: 'VERIFIED_ABSENT', pendingBackup: 'VERIFIED_ABSENT', automaticBackup: 'VERIFIED_ABSENT' });
function fixture() {
  const values = new Map<string, string>(); let observed = absent(), fail = false;
  const storage = { getItem: async (key: string) => values.get(key) ?? null,
    async setItem(key: string, value: string) { if (fail) throw Error('interrupted'); values.set(key, value); } };
  return { values, storage, owner: () => createBackupOwnerLifecycle(storage, async () => observed),
    observe(value: BackupLifecycleObservation) { observed = value; }, fail() { fail = true; } };
}
test('new verified genesis, persisted readback and owner restart', async () => {
  const f = fixture(); assert.equal(completeResetStatusEligible(await f.owner().status(identity)), false);
  assert.equal(await f.owner().initializeFresh(identity, true), true);
  assert.equal(completeResetStatusEligible(await f.owner().status(identity)), true);
  assert.equal(await f.owner().initializeFresh(identity, true), false);
});
test('existing unmarked or conflicting identity is not enrolled', async () => {
  const f = fixture(); assert.equal(await f.owner().initializeFresh(identity, false), false);
  await f.owner().initializeFresh(identity, true);
  assert.equal(completeResetStatusEligible(await f.owner().status({ ...identity, databaseId: 'c'.repeat(32) })), false);
});
for (const key of Object.keys(absent()) as (keyof BackupLifecycleObservation)[]) {
  for (const state of ['VERIFIED_PRESENT', 'UNKNOWN'] as const) test(key + ' ' + state + ' prevents genesis', async () => {
    const f = fixture(); f.observe({ ...absent(), [key]: state });
    assert.equal(await f.owner().initializeFresh(identity, true), false); assert.equal(f.values.size, 0);
  });
}
test('invalidation persisted before effects and survives restart', async () => {
  const f = fixture(); await f.owner().initializeFresh(identity, true);
  await f.owner().invalidateBeforeEffect();
  assert.equal(completeResetStatusEligible(await f.owner().status(identity)), false);
  assert.equal(await f.owner().initializeFresh(identity, true), false);
});
test('failed invalidation prevents caller effects', async () => {
  const f = fixture(); await f.owner().initializeFresh(identity, true); f.fail(); let effects = 0;
  await assert.rejects(async () => { await f.owner().invalidateBeforeEffect(); effects++; }); assert.equal(effects, 0);
});
test('interrupted genesis without durable record stays unknown', async () => {
  const f = fixture(); f.fail(); await assert.rejects(f.owner().initializeFresh(identity, true));
  assert.deepEqual(await f.owner().status(identity), unknownBackupStatus());
});
test('corrupt existing record cannot be repaired by initialization', async () => {
  const f = fixture(); f.values.set(BACKUP_LIFECYCLE_KEY, '{');
  assert.equal(await f.owner().initializeFresh(identity, true), false);
  assert.deepEqual(await f.owner().status(identity), unknownBackupStatus());
});
test('maintenance admission excludes lifecycle invalidation, prior invalidation blocks stale eligibility', async () => {
  const f = fixture(), admission = createPreferenceAdmission(); await f.owner().initializeFresh(identity, true);
  const claim = await admission.claimMaintenance();
  await assert.rejects(admission.write(() => f.owner().invalidateBeforeEffect()));
  claim.releaseVerified(); await admission.write(() => f.owner().invalidateBeforeEffect());
  assert.equal(completeResetStatusEligible(await f.owner().status(identity)), false);
});
