import assert from 'node:assert/strict';
import test from 'node:test';

import { accountAddAction, createAccountEntryNavigation } from '../../src/features/accounts/account-entry-navigation';

function routerFixture() {
  const calls: string[] = [];
  let history = true;
  return {
    calls,
    setHistory: (value: boolean) => { history = value; },
    router: {
      push: (href: '/add-account') => { calls.push('push:' + href); },
      canGoBack: () => history,
      back: () => { calls.push('back'); },
      replace: (href: '/(tabs)/more') => { calls.push('replace:' + href); },
    },
  };
}

test('both entry screens use the same root Add Account route with independent focus gates', () => {
  const account = createAccountEntryNavigation();
  const manage = createAccountEntryNavigation();
  const { router, calls } = routerFixture();
  assert.equal(account.add(router), true);
  assert.equal(account.add(router), false);
  assert.equal(manage.add(router), true);
  assert.equal(manage.add(router), false);
  assert.deepEqual(calls, ['push:/add-account', 'push:/add-account']);
  account.reset();
  assert.equal(account.add(router), true);
  assert.equal(manage.add(router), false);
  manage.reset();
  assert.equal(manage.add(router), true);
});

test('Manage Back and Add share one gate and preserve the More fallback', () => {
  const entry = createAccountEntryNavigation();
  const { router, calls, setHistory } = routerFixture();
  assert.equal(entry.add(router), true);
  assert.equal(entry.backFromManage(router), false);
  entry.reset();
  assert.equal(entry.backFromManage(router), true);
  assert.equal(entry.add(router), false);
  entry.reset();
  setHistory(false);
  assert.equal(entry.backFromManage(router), true);
  assert.deepEqual(calls, ['push:/add-account', 'back', 'replace:/(tabs)/more']);
});

test('failed Add navigation unlocks the entry gate; action is shared and stateless', () => {
  const entry = createAccountEntryNavigation();
  const { router, calls } = routerFixture();
  assert.throws(() => entry.add({ ...router, push: () => { throw new Error('push failed'); } }));
  const onPress = () => { entry.add(router); };
  const action = accountAddAction(onPress);
  assert.deepEqual(action, { label: '+', icon: 'add', accessibilityLabel: 'Add Account', onPress });
  action.onPress();
  action.onPress();
  assert.deepEqual(calls, ['push:/add-account']);
});
