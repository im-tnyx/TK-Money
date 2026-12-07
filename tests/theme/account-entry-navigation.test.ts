import assert from 'node:assert/strict';
import test from 'node:test';

import { accountAddAction, accountEditorRemovalIntent, createAccountEntryNavigation, requestAccountEditorClose } from '../../src/features/accounts/account-entry-navigation';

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

test('explicit editor Close exits once regardless of pending group picker or menu, preserving stack history', () => {
  for (const menuOpen of [false, true]) {
    const calls: string[] = [];
    const closing = { current: false };
    const router = {
      canGoBack: () => true,
      back: () => {
        assert.equal(closing.current, true);
        assert.equal(accountEditorRemovalIntent(closing.current, menuOpen), 'exit');
        calls.push('back');
      },
      replace: (href: '/(tabs)/account') => { calls.push('replace:' + href); },
    };
    const prepare = () => { assert.equal(closing.current, true); calls.push('hide-overlays-and-keyboard'); };
    assert.equal(requestAccountEditorClose(closing, router, prepare), true);
    assert.equal(requestAccountEditorClose(closing, router, prepare), false);
    assert.deepEqual(calls, ['hide-overlays-and-keyboard', 'back']);
  }
});

test('ordinary Back dismisses an active overlay; direct-entry Close falls back to Account', () => {
  assert.equal(accountEditorRemovalIntent(false, true), 'dismiss-menu');
  assert.equal(accountEditorRemovalIntent(false, false), 'dismiss-sheet');
  const calls: string[] = [];
  const closing = { current: false };
  const router = { canGoBack: () => false, back: () => { calls.push('back'); },
    replace: (href: '/(tabs)/account') => { calls.push('replace:' + href); } };
  assert.equal(requestAccountEditorClose(closing, router, () => calls.push('prepare')), true);
  assert.deepEqual(calls, ['prepare', 'replace:/(tabs)/account']);
});

test('editor Close unlocks if preparation or navigation throws and admits a retry', () => {
  const closing = { current: false };
  const router = { canGoBack: () => true, back: () => {}, replace: (_href: '/(tabs)/account') => {} };
  assert.throws(() => requestAccountEditorClose(closing, router, () => { throw new Error('prepare failed'); }));
  assert.equal(closing.current, false);
  assert.throws(() => requestAccountEditorClose(closing, { ...router, back: () => { throw new Error('back failed'); } }, () => {}));
  assert.equal(closing.current, false);
  assert.equal(requestAccountEditorClose(closing, router, () => {}), true);
});
