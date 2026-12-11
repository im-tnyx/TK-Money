import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeV10AccountNavigation, getNativeV10AccountNavigation,
  openNativeV10AccountEntry, exitNativeV10AccountEntry, type NativeV10EntryKind } from '../../src/features/accounts/native-v10-account-navigation';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from '../../src/features/accounts/integrated-account-screen-adapter';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
const focused = () => true;
function fixture() {
  const issued = new WeakSet<IntegratedAccountEntry>();
  let ready = true;
  const admission = { isEntryCurrent(entry: IntegratedAccountEntry, isFocused: () => boolean) {
    return ready && issued.has(entry) && isFocused();
  } };
  // A narrow navigation-boundary fixture: no mocked storage/financial write.
  const adapter = admission as unknown as Adapter;
  function issue(kind: NativeV10EntryKind): IntegratedAccountEntry {
    const target = kind === 'detail' ? { kind, source: 'saved', accountId: 'fixture-account' } : { kind };
    const entry = Object.freeze({ snapshot: Object.freeze({}), target: Object.freeze(target) }) as unknown as IntegratedAccountEntry;
    issued.add(entry);
    return entry;
  }
  return { adapter, issue, setReady: (value: boolean) => { ready = value; } };
}

test('native entry claims exactly once for its focused destination and retains only that mount lease', () => {
  const f = fixture(), nav = createNativeV10AccountNavigation(f.adapter);
  const entry = f.issue('add');
  let token = '';
  assert.equal(nav.open(entry, () => false, () => assert.fail('unfocused launch')), false);
  assert.equal(nav.open(entry, focused, value => { token = value; }), true);
  assert.ok(token);
  assert.equal(nav.open(entry, focused, () => assert.fail('duplicate launch')), false);
  assert.equal(nav.claim([token], 'add', focused), null);
  assert.equal(nav.claim(token, 'detail', focused), null);
  assert.equal(nav.claim(token, 'add', () => false), null);
  const lease = nav.claim(token, 'add', focused);
  assert.ok(lease);
  assert.strictEqual(lease.entry, entry);
  assert.equal(lease.isCurrent(), true);
  assert.equal(nav.claim(token, 'add', focused), null);
  lease.suspend();
  assert.equal(lease.isCurrent(), false);
  assert.equal(lease.resume(), true);
  assert.equal(lease.isCurrent(), true);
  lease.suspend();
  f.setReady(false);
  assert.equal(lease.resume(), false);
  assert.equal(lease.isCurrent(), false);
  assert.equal(nav.claim(token, 'add', focused), null);
});

test('native entry denies foreign, forged, stale and superseded requests and clears a failed dispatch', () => {
  const f = fixture(), foreign = fixture(), nav = createNativeV10AccountNavigation(f.adapter);
  const other = createNativeV10AccountNavigation(foreign.adapter);
  assert.equal(nav.open(foreign.issue('add'), focused, () => assert.fail('foreign launch')), false);
  let old = '', current = '', thrown = '';
  assert.equal(nav.open(f.issue('detail'), focused, value => { old = value; }), true);
  assert.equal(nav.open(f.issue('manage'), focused, value => { current = value; }), true);
  assert.notEqual(old, current);
  assert.equal(nav.claim(old, 'detail', focused), null);
  assert.equal(other.claim(current, 'manage', focused), null);
  assert.equal(nav.claim('forged', 'manage', focused), null);
  f.setReady(false);
  assert.equal(nav.claim(current, 'manage', focused), null);
  f.setReady(true);
  assert.equal(nav.claim(current, 'manage', focused), null);
  assert.throws(() => nav.open(f.issue('add'), focused, value => { thrown = value; throw Error('navigation failed'); }), /navigation failed/);
  assert.equal(nav.claim(thrown, 'add', focused), null);
  let next = '';
  assert.equal(nav.open(f.issue('add'), focused, value => { next = value; }), true);
  assert.ok(nav.claim(next, 'add', focused));
});

test('native route bridge shares one adapter registry and serializes only the ephemeral token', () => {
  const f = fixture();
  const registry = getNativeV10AccountNavigation(f.adapter);
  assert.strictEqual(getNativeV10AccountNavigation(f.adapter), registry);
  const targets = [['add', '/add-account'], ['detail', '/account-detail'], ['manage', '/(tabs)/more/manage-accounts']] as const;
  for (const [kind, pathname] of targets) {
    const entry = f.issue(kind);
    const dispatched: Array<{ pathname: string; params: { accountEntry: string } }> = [];
    assert.equal(openNativeV10AccountEntry(f.adapter, entry, focused, { push: href => { dispatched.push(href); } }), true);
    assert.equal(dispatched.length, 1);
    const [href] = dispatched;
    assert.equal(href.pathname, pathname);
    assert.deepEqual(Object.keys(href.params), ['accountEntry']);
    assert.ok(!href.params.accountEntry.includes('fixture-account'));
    const lease = registry.claim(href.params.accountEntry, kind, focused);
    assert.strictEqual(lease?.entry, entry);
    lease?.suspend();
  }
});

test('native exit keeps unsaved origin, returns settled Add to Account and uses safe fallback paths', () => {
  const calls: string[] = [];
  let canGoBack = true;
  const router = { canGoBack: () => canGoBack, back: () => { calls.push('back'); },
    replace: (href: string) => { calls.push(href); } };
  exitNativeV10AccountEntry('add', false, router);
  exitNativeV10AccountEntry('add', true, router);
  exitNativeV10AccountEntry('detail', false, router);
  exitNativeV10AccountEntry('manage', false, router);
  canGoBack = false;
  exitNativeV10AccountEntry('add', false, router);
  exitNativeV10AccountEntry('detail', false, router);
  exitNativeV10AccountEntry('manage', false, router);
  assert.deepEqual(calls, ['back', '/(tabs)/account', 'back', 'back', '/(tabs)/account', '/(tabs)/account', '/(tabs)/more']);
});
