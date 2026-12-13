import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRestoreFlow, reduceRestoreFlow } from '../../src/features/settings/restore-flow';

test('sample full backup preview goes directly from details to result and resets cleanly', () => {
  let state = reduceRestoreFlow(initialRestoreFlow, { type: 'details', source: 'sample' });
  assert.equal(state.stage, 'details');
  assert.equal(reduceRestoreFlow(state, { type: 'verified' }), state);
  state = reduceRestoreFlow(state, { type: 'start-sample' });
  assert.deepEqual(state, { stage: 'result', source: 'sample', complete: false });
  state = reduceRestoreFlow(state, { type: 'finish' });
  assert.equal(state.complete, true);
  assert.equal(reduceRestoreFlow(state, { type: 'reset' }), initialRestoreFlow);
});
test('real encrypted backup requires verified transition; sample action cannot bypass it', () => {
  for (const source of ['local', 'file'] as const) {
    const details = reduceRestoreFlow(initialRestoreFlow, { type: 'details', source });
    assert.equal(reduceRestoreFlow(details, { type: 'start-sample' }), details);
    assert.equal(reduceRestoreFlow(details, { type: 'finish' }), details);
    const result = reduceRestoreFlow(details, { type: 'verified' });
    assert.deepEqual(result, { stage: 'result', source, complete: false });
    assert.equal(reduceRestoreFlow(result, { type: 'verified' }), result);
    assert.equal(reduceRestoreFlow(result, { type: 'reset' }), initialRestoreFlow);
  }
});
test('no direct completion or verification from source', () => {
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'finish' }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'verified' }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'start-sample' }), initialRestoreFlow);
});
