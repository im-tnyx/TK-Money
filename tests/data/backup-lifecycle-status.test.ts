import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileBackupLifecycleStatus, completeResetStatusEligible, unknownBackupStatus,
  type BackupLifecycleObservation } from '../../src/data/maintenance/backup-lifecycle-status';
const identity = { installationId: 'a'.repeat(32), databaseId: 'b'.repeat(32) };
const provenance = JSON.stringify({ version: 1, state: 'fresh-owned-empty', ...identity });
const absent = Object.fromEntries(Object.keys(unknownBackupStatus()).map(key => [key, 'VERIFIED_ABSENT'])) as BackupLifecycleObservation;
test('synthetic complete observations require exact provenance binding', () => {
  const result = reconcileBackupLifecycleStatus(provenance, identity, absent);
  assert.equal(completeResetStatusEligible(result), true);
});
for (const raw of [null, '', '{', '{}', JSON.stringify({ version: 1, state: 'fresh-owned-empty', ...identity, extra: true }),
  JSON.stringify({ version: 1, state: 'fresh-owned-empty', ...identity, databaseId: 'c'.repeat(32) })]) {
  test('missing malformed or mismatched provenance cannot issue absence: ' + String(raw), () => {
    assert.deepEqual(reconcileBackupLifecycleStatus(raw, identity, absent), unknownBackupStatus());
  });
}
for (const key of Object.keys(absent) as (keyof BackupLifecycleObservation)[]) {
  test(key + ' present or unknown independently blocks Complete Reset', () => {
    for (const value of ['VERIFIED_PRESENT', 'UNKNOWN'] as const) {
      const observed = { ...absent, [key]: value };
      const result = reconcileBackupLifecycleStatus(provenance, identity, observed);
      assert.equal(result[key], value); assert.equal(completeResetStatusEligible(result), false);
    }
    const present = reconcileBackupLifecycleStatus(null, identity, { ...absent, [key]: 'VERIFIED_PRESENT' });
    assert.equal(present[key], 'VERIFIED_PRESENT');
  });
}
test('reader does not mutate expected identity or observations', () => {
  const before = JSON.stringify(absent); reconcileBackupLifecycleStatus(provenance, identity, absent);
  assert.equal(JSON.stringify(absent), before);
});
