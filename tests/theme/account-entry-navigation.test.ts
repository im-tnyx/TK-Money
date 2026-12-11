import assert from 'node:assert/strict';
import test from 'node:test';

import { accountAddAction, accountEditorInteraction, createAccountEntryNavigation, requestAccountEditorClose, requestSavedAccountEditorClose, scheduleAccountEditorClose } from '../../src/features/accounts/account-entry-navigation';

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

function exitFixture(history = true) {
  const closing = { current: false };
  const calls: string[] = [];
  const frames = new Map<number, () => void>();
  let nextId = 0;
  let focused = true;
  let ignore = false;
  let fail = false;
  const router = {
    isFocused: () => focused,
    canGoBack: () => history,
    back: () => {
      calls.push('back');
      if (fail) throw new Error('back failed');
      if (!ignore) focused = false;
    },
    replace: (href: '/(tabs)/account') => { calls.push('replace:' + href); focused = false; },
  };
  const request = (cb: () => void) => { const id = ++nextId; frames.set(id, cb); return id; };
  const cancel = (id: number) => { frames.delete(id); };
  const step = () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(cb => cb()); };
  const schedule = () => scheduleAccountEditorClose(closing, router, request, cancel, () => calls.push('restore'));
  const begin = () => requestAccountEditorClose(closing, () => calls.push('prepare'));
  return { closing, calls, step, begin, schedule, captured: () => [...frames.values()][0]!,
    setFocused: (value: boolean) => { focused = value; },
    setIgnore: (value: boolean) => { ignore = value; },
    setFail: (value: boolean) => { fail = value; } };
}

test('overlay admission and route removal guard are independent during an explicit Close', () => {
  for (const [sheet, menu] of [[false, false], [true, false], [false, true]] as const) {
    assert.deepEqual(accountEditorInteraction(sheet, menu, false), {
      interactionBlocked: sheet || menu, preventRemove: sheet || menu,
    });
    assert.deepEqual(accountEditorInteraction(sheet, menu, true), {
      interactionBlocked: true, preventRemove: false,
    });
  }
});

test('explicit editor Close dispatches once only after the committed guard release and preserves history', () => {
  const f = exitFixture();
  assert.equal(f.begin(), true);
  assert.equal(f.begin(), false);
  assert.deepEqual(f.calls, ['prepare']);
  assert.equal(accountEditorInteraction(true, false, f.closing.current).preventRemove, false);
  const dispose = f.schedule();
  f.step();
  assert.deepEqual(f.calls, ['prepare']);
  f.step();
  assert.deepEqual(f.calls, ['prepare', 'back']);
  f.step(); f.step(); dispose();
  assert.deepEqual(f.calls, ['prepare', 'back']);
});

test('direct entry falls back to Account and unfocused or cancelled exits do not pop another route', () => {
  const direct = exitFixture(false);
  direct.begin(); direct.schedule(); direct.step(); direct.step();
  assert.deepEqual(direct.calls, ['prepare', 'replace:/(tabs)/account']);
  for (const mode of ['cancel', 'blur'] as const) {
    const f = exitFixture();
    f.begin(); const dispose = f.schedule(); f.step();
    const stale = f.captured();
    if (mode === 'cancel') dispose();
    else f.setFocused(false);
    stale();
    assert.deepEqual(f.calls, ['prepare']);
    dispose();
  }
});

test('ignored or failed navigation restores editor admission and allows another Close', () => {
  for (const mode of ['ignore', 'throw'] as const) {
    const f = exitFixture();
    f.setIgnore(mode === 'ignore');
    f.setFail(mode === 'throw');
    f.begin(); f.schedule(); f.step(); f.step();
    if (mode === 'ignore') {
      assert.equal(f.closing.current, true);
      f.step(); f.step();
    }
    assert.equal(f.closing.current, false);
    assert.deepEqual(f.calls, ['prepare', 'back', 'restore']);
    assert.deepEqual(accountEditorInteraction(false, false, f.closing.current), { interactionBlocked: false, preventRemove: false });
    f.setIgnore(false); f.setFail(false);
    assert.equal(f.begin(), true);
    f.schedule(); f.step(); f.step();
    assert.deepEqual(f.calls, ['prepare', 'back', 'restore', 'prepare', 'back']);
  }
});

test('editor Close unlocks if preparation throws before the guard-release render', () => {
  const closing = { current: false };
  assert.throws(() => requestAccountEditorClose(closing, () => { throw new Error('prepare failed'); }));
  assert.equal(closing.current, false);
});

test('Add and Account Detail share the focus gate while their router ports stay narrow', () => {
  const entry = createAccountEntryNavigation();
  const { router, calls } = routerFixture();
  const details: { pathname: string; params: { accountId: string; source: 'saved' | 'sample' } }[] = [];
  const detailRouter = { push: (href: { pathname: '/account-detail'; params: { accountId: string; source: 'saved' | 'sample' } }) => { details.push(href); } };
  const target = { accountId: 'cash-1', source: 'saved' as const };
  let taps = 0;
  const tap = () => { taps++; };
  assert.equal(entry.add(router), true);
  assert.equal(entry.openDetail(detailRouter, target, tap), false);
  assert.equal(taps, 0);
  entry.reset();
  assert.equal(entry.openDetail(detailRouter, target, tap), true);
  assert.equal(entry.openDetail(detailRouter, { accountId: 'cash-2', source: 'saved' }, tap), false);
  assert.equal(entry.add(router), false);
  assert.equal(entry.backFromManage(router), false);
  assert.deepEqual(details, [{ pathname: '/account-detail', params: target }]);
  assert.deepEqual(calls, ['push:/add-account']);
  assert.equal(taps, 1);
  entry.reset();
  assert.throws(() => entry.openDetail({ push: () => { throw new Error('push failed'); } }, target, tap));
  assert.equal(entry.add(router), true);
});

test('successful editor auto-close is admitted once only for its current focused completion', () => {
  const attempted = { current: null as string | null };
  const f = exitFixture(false);
  let eligible = false;
  const close = () => { f.begin(); };
  assert.equal(requestSavedAccountEditorClose(attempted, null, () => true, close), false);
  assert.equal(requestSavedAccountEditorClose(attempted, 'saved-editor', () => eligible, close), false);
  assert.deepEqual(f.calls, []);
  eligible = true;
  assert.equal(requestSavedAccountEditorClose(attempted, 'saved-editor', id => id === 'saved-editor' && eligible, close), true);
  assert.equal(requestSavedAccountEditorClose(attempted, 'saved-editor', () => true, close), false);
  f.schedule(); f.step(); f.step();
  assert.deepEqual(f.calls, ['prepare', 'replace:/(tabs)/account']);
  // Even if navigation restores the editor, do not automatically dispatch again.
  f.closing.current = false;
  assert.equal(requestSavedAccountEditorClose(attempted, 'saved-editor', () => true, close), false);
  assert.equal(f.begin(), true);
  assert.deepEqual(f.calls, ['prepare', 'replace:/(tabs)/account', 'prepare']);
});
