import assert from 'node:assert/strict';
import test from 'node:test';
import { initialPasswordVisibility, reducePasswordVisibility } from '../../src/features/settings/backup-password-visibility';

test('only the focused password field may reveal, and moving focus hides both', () => {
  let state = initialPasswordVisibility;
  state = reducePasswordVisibility(state, { type: 'toggle', field: 'password' });
  assert.equal(state, initialPasswordVisibility);
  state = reducePasswordVisibility(state, { type: 'focus', field: 'password' });
  assert.deepEqual(state, { active: 'password', revealed: false });
  state = reducePasswordVisibility(state, { type: 'toggle', field: 'password' });
  assert.deepEqual(state, { active: 'password', revealed: true });
  assert.equal(reducePasswordVisibility(state, { type: 'toggle', field: 'confirmation' }), state);
  state = reducePasswordVisibility(state, { type: 'focus', field: 'confirmation' });
  assert.deepEqual(state, { active: 'confirmation', revealed: false });
  assert.equal(reducePasswordVisibility(state, { type: 'blur', field: 'password' }), state);
  state = reducePasswordVisibility(state, { type: 'toggle', field: 'confirmation' });
  assert.deepEqual(state, { active: 'confirmation', revealed: true });
  assert.equal(reducePasswordVisibility(state, { type: 'focus', field: 'confirmation' }), state);
  state = reducePasswordVisibility(state, { type: 'toggle', field: 'confirmation' });
  assert.deepEqual(state, { active: 'confirmation', revealed: false });
  state = reducePasswordVisibility(state, { type: 'toggle', field: 'confirmation' });
  assert.equal(reducePasswordVisibility(state, { type: 'blur', field: 'confirmation' }), initialPasswordVisibility);
  assert.equal(reducePasswordVisibility(state, { type: 'reset' }), initialPasswordVisibility);
});
