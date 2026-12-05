import assert from 'node:assert/strict';
import test from 'node:test';

import { createSettingsNavigationGate, settingsBackAction, settingsStackAnimation } from '../../src/features/settings/settings-navigation';

test('rapid More presses open one route and produce one haptic tap until focus returns', () => {
  const gate = createSettingsNavigationGate();
  let routes = 0;
  let taps = 0;
  const open = () => gate.open(() => { routes += 1; }, () => { taps += 1; });

  assert.equal(open(), true);
  assert.equal(open(), false);
  assert.equal(open(), false);
  assert.deepEqual([routes, taps], [1, 1]);

  gate.reset(); // More regained focus after Back or a tab switch.
  assert.equal(open(), true);
  assert.deepEqual([routes, taps], [2, 2]);
});

test('failed navigation does not leave the More card locked', () => {
  const gate = createSettingsNavigationGate();
  assert.throws(() => gate.open(() => { throw new Error('navigation failed'); }, () => {}));
  assert.equal(gate.open(() => {}, () => {}), true);
});

test('Back dismisses a sheet before removing the route and waits for a pending preference write', () => {
  assert.equal(settingsBackAction('font', false), 'dismiss');
  assert.equal(settingsBackAction('font', true), 'wait');
  assert.equal(settingsBackAction(null, true), 'navigate');
  assert.equal(settingsBackAction(null, false), 'navigate');
});

test('More Stack disables transition animation for Reduce Motion', () => {
  assert.equal(settingsStackAnimation(true), 'none');
  assert.equal(settingsStackAnimation(false), 'default');
});
