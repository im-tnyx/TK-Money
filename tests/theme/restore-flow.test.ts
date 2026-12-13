import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRestoreFlow, reduceRestoreFlow, requiresRestorePassword, canStartSampleRestore, SAMPLE_RESTORE_PASSWORD } from '../../src/features/settings/restore-flow';

test('unencrypted sample skips password and completes full restore preview', () => {
  let state = reduceRestoreFlow(initialRestoreFlow, { type: 'sample-details', encryption: 'off' });
  assert.equal(requiresRestorePassword(state), false);
  assert.equal(canStartSampleRestore(state, ''), true);
  assert.equal(reduceRestoreFlow(state, { type: 'verified' }), state);
  state = reduceRestoreFlow(state, { type: 'start-sample', password: '' });
  assert.deepEqual(state, { stage: 'result', source: 'sample', encryption: 'off', complete: false });
  state = reduceRestoreFlow(state, { type: 'finish' });
  assert.equal(state.complete, true);
  assert.equal(reduceRestoreFlow(state, { type: 'reset' }), initialRestoreFlow);
});
test('encrypted sample requires only the documented test password', () => {
  const state = reduceRestoreFlow(initialRestoreFlow, { type: 'sample-details', encryption: 'on' });
  assert.equal(requiresRestorePassword(state), true);
  assert.equal(canStartSampleRestore(state, ''), false);
  assert.equal(canStartSampleRestore(state, 'incorrect'), false);
  assert.equal(reduceRestoreFlow(state, { type: 'start-sample', password: 'incorrect' }), state);
  assert.equal(canStartSampleRestore(state, SAMPLE_RESTORE_PASSWORD), true);
  const result = reduceRestoreFlow(state, { type: 'start-sample', password: SAMPLE_RESTORE_PASSWORD });
  assert.equal(result.stage, 'result');
  assert.equal(requiresRestorePassword(result), false);
  assert.equal(Object.hasOwn(result, 'password'), false);
});
test('all real backup sources still require verification; sample action cannot bypass it', () => {
  for (const source of ['local', 'file'] as const) {
    const details = reduceRestoreFlow(initialRestoreFlow, { type: 'details', source });
    assert.equal(details.encryption, 'on');
    assert.equal(requiresRestorePassword(details), true);
    assert.equal(canStartSampleRestore(details, SAMPLE_RESTORE_PASSWORD), false);
    assert.equal(reduceRestoreFlow(details, { type: 'start-sample', password: SAMPLE_RESTORE_PASSWORD }), details);
    assert.equal(reduceRestoreFlow(details, { type: 'sample-details', encryption: 'off' }), details);
    assert.equal(reduceRestoreFlow(details, { type: 'finish' }), details);
    const result = reduceRestoreFlow(details, { type: 'verified' });
    assert.deepEqual(result, { stage: 'result', source, encryption: 'on', complete: false });
    assert.equal(reduceRestoreFlow(result, { type: 'verified' }), result);
    assert.equal(reduceRestoreFlow(result, { type: 'reset' }), initialRestoreFlow);
  }
});
test('no direct completion or verification from source', () => {
  assert.equal(requiresRestorePassword(initialRestoreFlow), false);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'finish' }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'verified' }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'start-sample', password: '' }), initialRestoreFlow);
});
