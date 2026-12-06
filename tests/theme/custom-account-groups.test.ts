import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCOUNT_GROUPS } from '../../src/features/accounts/account-setup-session';
import { applyCustomGroupAction, createCustomGroupController, defaultCustomGroups, isCustomGroupPreferences, normalizeCustomGroupName, parseCustomGroups, MAX_CUSTOM_GROUPS, MAX_CUSTOM_GROUP_NAME_LENGTH, type CustomGroupAction, type CustomGroupPreferences } from '../../src/shared/account-groups/custom-account-groups';

const builtIns = ACCOUNT_GROUPS.map(({ label }) => label);
function apply(current: CustomGroupPreferences, action: CustomGroupAction) {
  const result = applyCustomGroupAction(current, action, builtIns);
  if (!result.ok) throw Error(result.error);
  return result.preferences;
}

test('custom group names normalize, validate length/control characters and reject built-in or custom duplicates', () => {
  assert.equal(MAX_CUSTOM_GROUPS, 5);
  assert.equal(MAX_CUSTOM_GROUP_NAME_LENGTH, 20);
  assert.equal(normalizeCustomGroupName('  Travel   Fund  '), 'Travel Fund');
  assert.equal(normalizeCustomGroupName('Cafe\u0301'), 'Café');
  for (const value of ['', '   ', 'x'.repeat(21), 'A\nB', 'A\u200bB', 'A\u0000B']) assert.equal(normalizeCustomGroupName(value), null);
  assert.equal(normalizeCustomGroupName('x'.repeat(20)), 'x'.repeat(20));
  let current = defaultCustomGroups();
  for (const name of builtIns) assert.deepEqual(applyCustomGroupAction(current, { type: 'add', name: ' ' + name.toUpperCase() + ' ' }, builtIns), { ok: false, error: 'duplicate' });
  current = apply(current, { type: 'add', name: '  Travel   Fund  ' });
  assert.deepEqual(applyCustomGroupAction(current, { type: 'add', name: 'travel fund' }, builtIns), { ok: false, error: 'duplicate' });
  assert.deepEqual(applyCustomGroupAction(current, { type: 'rename', id: 'custom-1', name: 'Cash' }, builtIns), { ok: false, error: 'duplicate' });
  assert.equal(apply(current, { type: 'rename', id: 'custom-1', name: 'Travel Fund' }), current);
  assert.equal(apply(current, { type: 'rename', id: 'custom-1', name: 'travel fund' }).groups[0]?.name, 'travel fund');
});

test('five-label cap, stable IDs, deletion never reuses an old ID, rename and delete reject missing IDs', () => {
  let current = defaultCustomGroups();
  for (let i = 1; i <= 5; i++) current = apply(current, { type: 'add', name: 'Label ' + i });
  assert.deepEqual(applyCustomGroupAction(current, { type: 'add', name: 'Extra' }, builtIns), { ok: false, error: 'limit' });
  current = apply(current, { type: 'remove', id: 'custom-2' });
  assert.deepEqual(current.groups.map(({ id }) => id), ['custom-1', 'custom-3', 'custom-4', 'custom-5']);
  current = apply(current, { type: 'add', name: 'Replacement' });
  assert.equal(current.groups.at(-1)?.id, 'custom-6');
  current = apply(current, { type: 'rename', id: 'custom-3', name: 'Renamed' });
  assert.equal(current.groups.find(({ id }) => id === 'custom-3')?.name, 'Renamed');
  assert.deepEqual(applyCustomGroupAction(current, { type: 'remove', id: 'custom-2' }, builtIns), { ok: false, error: 'missing' });
  assert.deepEqual(applyCustomGroupAction(current, { type: 'rename', id: 'cash', name: 'No' }, builtIns), { ok: false, error: 'missing' });
  assert.deepEqual(parseCustomGroups(JSON.stringify(current), builtIns), current);
});

test('versioned records reject malformed, colliding or noncanonical names and IDs', () => {
  const current = apply(defaultCustomGroups(), { type: 'add', name: 'Travel' });
  assert.deepEqual(parseCustomGroups(null, builtIns), defaultCustomGroups());
  assert.equal(isCustomGroupPreferences(current, builtIns), true);
  const invalid = [
    { ...current, version: 2 }, { ...current, nextId: 1 }, { ...current, nextId: NaN },
    { ...current, groups: [{ id: 'custom-01', name: 'Travel' }] },
    { ...current, groups: [{ id: 'custom-1', name: 'Cash' }] },
    { ...current, groups: [{ id: 'custom-1', name: ' Travel ' }] },
    { ...current, nextId: 3, groups: [{ id: 'custom-1', name: 'Travel' }, { id: 'custom-2', name: 'TRAVEL' }] },
    { ...current, nextId: 3, groups: [{ id: 'custom-1', name: 'Travel' }, { id: 'custom-1', name: 'Other' }] },
  ];
  for (const item of invalid) {
    assert.equal(isCustomGroupPreferences(item, builtIns), false);
    assert.throws(() => parseCustomGroups(JSON.stringify(item), builtIns));
  }
  assert.throws(() => parseCustomGroups('broken JSON', builtIns));
});

test('lazy controller blocks stale/overlapping writes, keeps committed state during writes, and reloads stable IDs', async () => {
  let raw: string | null = null;
  let reads = 0;
  let writes = 0;
  let finish: (() => void) | undefined;
  const store = {
    read: async () => { reads++; return raw; },
    write: (value: CustomGroupPreferences) => {
      writes++;
      return new Promise<void>((resolve) => { finish = () => { raw = JSON.stringify(value); resolve(); }; });
    },
  };
  const controller = createCustomGroupController(store, builtIns);
  assert.equal(reads, 0);
  assert.equal(await controller.commit({ type: 'add', name: 'Travel' }, controller.getSnapshot().preferences), 'stale');
  await Promise.all([controller.hydrate(), controller.hydrate()]);
  assert.equal(reads, 1);
  const before = controller.getSnapshot().preferences;
  const pending = controller.commit({ type: 'add', name: 'Travel' }, before);
  assert.equal(controller.getSnapshot().isSaving, true);
  assert.equal(controller.getSnapshot().preferences, before);
  assert.equal(await controller.commit({ type: 'add', name: 'Other' }, before), 'stale');
  assert.equal(writes, 1);
  finish!();
  assert.equal(await pending, 'saved');
  const after = controller.getSnapshot().preferences;
  assert.equal(await controller.commit({ type: 'remove', id: 'custom-1' }, before), 'stale');
  assert.equal(await controller.commit({ type: 'rename', id: 'custom-1', name: 'Travel' }, after), 'unchanged');
  assert.equal(writes, 1);
  const remount = createCustomGroupController(store, builtIns);
  await remount.hydrate();
  assert.deepEqual(remount.getSnapshot().preferences, after);
});

test('read/encoding errors block custom writes and failed delete preserves prior preference for retry', async () => {
  const initial = apply(defaultCustomGroups(), { type: 'add', name: 'Travel' });
  let raw = 'invalid';
  let readFails = true;
  let writeFails = true;
  let writes = 0;
  const controller = createCustomGroupController({
    read: async () => { if (readFails) throw Error('read'); return raw; },
    write: async (value) => { writes++; if (writeFails) throw Error('write'); raw = JSON.stringify(value); },
  }, builtIns);
  await controller.hydrate();
  assert.equal(controller.getSnapshot().hasReadError, true);
  readFails = false;
  await controller.hydrate();
  assert.equal(controller.getSnapshot().hasReadError, true);
  assert.equal(await controller.commit({ type: 'add', name: 'New' }, controller.getSnapshot().preferences), 'stale');
  assert.equal(writes, 0);
  raw = JSON.stringify(initial);
  await controller.hydrate();
  assert.equal(controller.getSnapshot().isReady, true);
  const before = controller.getSnapshot().preferences;
  assert.equal(await controller.commit({ type: 'remove', id: 'custom-1' }, before), 'failed');
  assert.equal(controller.getSnapshot().preferences, before);
  assert.equal(raw, JSON.stringify(initial));
  writeFails = false;
  assert.equal(await controller.commit({ type: 'remove', id: 'custom-1' }, before), 'saved');
  assert.deepEqual(controller.getSnapshot().preferences, { version: 1, nextId: 2, groups: [] });
});
