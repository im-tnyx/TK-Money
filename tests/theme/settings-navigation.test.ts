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

test('the shared gate rejects different currency routes until focus returns', () => {
  const gate = createSettingsNavigationGate();
  const opened: string[] = [];
  let taps = 0;
  const open = (route: string) => gate.open(() => opened.push(route), () => { taps++; });
  assert.equal(open('currency-main'), true);
  assert.equal(open('currency-sub'), false);
  assert.equal(open('settings'), false);
  gate.reset();
  assert.equal(open('currency-sub'), true);
  gate.reset();
  assert.equal(open('USD-detail'), true);
  assert.equal(open('EUR-detail'), false);
  assert.deepEqual(opened, ['currency-main', 'currency-sub', 'USD-detail']);
  assert.equal(taps, 3);
});

test('Manage Accounts shares the More navigation gate with existing settings and resets after focus', () => {
  const gate = createSettingsNavigationGate();
  const opened: string[] = [];
  let taps = 0;
  const open = (route: string) => gate.open(() => opened.push(route), () => { taps++; });

  assert.equal(open('manage-accounts'), true);
  assert.equal(open('manage-accounts'), false);
  assert.equal(open('currency-main'), false);
  assert.equal(open('settings'), false);
  assert.deepEqual(opened, ['manage-accounts']);
  assert.equal(taps, 1);

  gate.reset();
  assert.equal(open('currency-main'), true);
  gate.reset();
  assert.equal(open('manage-accounts'), true);
  assert.deepEqual(opened, ['manage-accounts', 'currency-main', 'manage-accounts']);
  assert.equal(taps, 3);
});

test('Account Groups and Manage Accounts share the More single-flight gate', () => {
  const gate = createSettingsNavigationGate();
  const opened: string[] = [];
  let taps = 0;
  const open = (route: string) => gate.open(() => opened.push(route), () => { taps++; });
  assert.equal(open('account-groups'), true);
  assert.equal(open('account-groups'), false);
  assert.equal(open('manage-accounts'), false);
  assert.equal(open('currency-main'), false);
  gate.reset();
  assert.equal(open('manage-accounts'), true);
  assert.deepEqual(opened, ['account-groups', 'manage-accounts']);
  assert.equal(taps, 2);
});
