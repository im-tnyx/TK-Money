import assert from 'node:assert/strict';
import test from 'node:test';
import { createReminderEditorAdmission } from '../../src/features/accounts/application/payment-reminder-editor-admission';

test('unfocused or superseded reminder callbacks cannot claim a Save', () => {
  const gate = createReminderEditorAdmission(); assert.equal(gate.claim(gate.display()), null);
  gate.activate(); const old = gate.display(), newest = gate.display();
  assert.equal(gate.claim(old), null); assert.equal(gate.invalidate(old), false);
  const lease = gate.claim(newest); assert.ok(lease);
  assert.equal(gate.claim(newest), null); assert.equal(gate.release(lease), true);
  assert.equal(gate.claim(newest), null, 'A completed action must not revive an old callback');
  assert.ok(gate.claim(gate.display()));
});

test('a reminder row edit invalidates queued Save before the next render', () => {
  const gate = createReminderEditorAdmission(); gate.activate();
  const beforeEdit = gate.display(); assert.equal(gate.invalidate(beforeEdit), true);
  assert.equal(gate.claim(beforeEdit), null); assert.equal(gate.invalidate(beforeEdit), false);
  const next = gate.display(); assert.ok(gate.claim(next));
});

test('refocus during a pending read waits, then loads the current selection exactly once', () => {
  const gate = createReminderEditorAdmission(); const oldEpoch = gate.activate();
  const old = gate.claimLoad(oldEpoch); assert.ok(old);
  gate.deactivate(oldEpoch); const currentEpoch = gate.activate();
  let reads = 0;
  gate.requestLoad(currentEpoch, () => { reads++; assert.ok(gate.claimLoad(currentEpoch)); });
  assert.equal(reads, 0); assert.equal(gate.isLive(oldEpoch), false);
  assert.equal(gate.claim(gate.display()), null);
  assert.equal(gate.release(old), true); assert.equal(reads, 1);
  assert.equal(gate.release(old), false); assert.equal(reads, 1);
});

test('a deferred reminder load is discarded when its focus leaves', () => {
  const gate = createReminderEditorAdmission(), oldEpoch = gate.activate();
  const old = gate.claimLoad(oldEpoch); assert.ok(old);
  const nextEpoch = gate.activate(); let reads = 0;
  gate.requestLoad(nextEpoch, () => { reads++; }); gate.deactivate(nextEpoch);
  assert.equal(gate.release(old), true); assert.equal(reads, 0);
  assert.equal(gate.requestLoad(nextEpoch, () => { reads++; }), false);
  assert.equal(reads, 0);
});

test('only the latest active selection reloads after old reminder work settles', () => {
  const gate = createReminderEditorAdmission(), oldEpoch = gate.activate();
  const old = gate.claimLoad(oldEpoch); assert.ok(old);
  const stale = gate.activate(); const reads: string[] = [];
  gate.requestLoad(stale, () => { reads.push('stale'); });
  const latest = gate.activate(); gate.requestLoad(latest, () => { reads.push('latest'); });
  assert.equal(gate.release(old), true); assert.deepEqual(reads, ['latest']);
});

test('foreign leases and stale focus cleanup cannot unlock current reminder work', () => {
  const gate = createReminderEditorAdmission(), oldEpoch = gate.activate();
  const active = gate.activate(), shown = gate.display(), lease = gate.claim(shown); assert.ok(lease);
  gate.deactivate(oldEpoch); assert.equal(gate.isCurrent(shown), false);
  assert.equal(gate.isLive(active), true);
  assert.equal(gate.release({ epoch: active }), false);
  assert.equal(gate.claimLoad(active), null);
  assert.equal(gate.release(lease), true); assert.ok(gate.claimLoad(active));
});
