import assert from 'node:assert/strict';
import test from 'node:test';
import { initialRestoreFlow, reduceRestoreFlow, sampleRestoreAccounts } from '../../src/features/settings/restore-flow';

test('four stage sample preview selects all, rejects unknown accounts and cannot start empty', () => {
  const ids = sampleRestoreAccounts.map(account => account.id);
  let state = reduceRestoreFlow(initialRestoreFlow, { type: 'details', source: 'sample' });
  state = reduceRestoreFlow(state, { type: 'accounts', ids });
  assert.deepEqual(state.selectedIds, ids);
  assert.equal(state.settings, false);
  assert.equal(reduceRestoreFlow(state, { type: 'toggle', id: 'unknown', ids }), state);
  state = reduceRestoreFlow(state, { type: 'toggle-all', ids });
  assert.equal(reduceRestoreFlow(state, { type: 'start' }), state);
  state = reduceRestoreFlow(state, { type: 'toggle', id: ids[0], ids });
  state = reduceRestoreFlow(state, { type: 'toggle-settings' });
  state = reduceRestoreFlow(state, { type: 'start' });
  assert.equal(state.stage, 'result');
  assert.equal(state.complete, false);
  state = reduceRestoreFlow(state, { type: 'finish' });
  assert.equal(state.complete, true);
  assert.equal(reduceRestoreFlow(state, { type: 'reset' }), initialRestoreFlow);
});
test('invalid stage transitions cannot bypass details or complete early', () => {
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'accounts', ids: ['x'] }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'finish' }), initialRestoreFlow);
  assert.equal(reduceRestoreFlow(initialRestoreFlow, { type: 'start' }), initialRestoreFlow);
});

test('back from account selection clears selection and settings before unlock again', () => {
  let state = reduceRestoreFlow(initialRestoreFlow, { type: 'details', source: 'local' });
  state = reduceRestoreFlow(state, { type: 'accounts', ids: ['verified'] });
  state = reduceRestoreFlow(state, { type: 'toggle-settings' });
  state = reduceRestoreFlow(state, { type: 'back' });
  assert.deepEqual(state, { stage: 'details', source: 'local', selectedIds: [], settings: false, complete: false });
});
