import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountPresentationContinuity, accountPresentationPending } from '../../src/features/accounts/account-presentation-continuity';
import { createSheetBodyRetention } from '../../src/shared/ui/use-retained-sheet-body';
import type { IntegratedV10Snapshot } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';

test('verified display persists only during pending work and swaps atomically to verified readback', () => {
  const memory = createAccountPresentationContinuity<object>(), scope = [{}], before = Object.freeze({ name: 'Synthetic Before' }), after = Object.freeze({ name: 'Synthetic After' });
  assert.equal(memory.select(scope, null, true), null);
  assert.equal(memory.select(scope, before, false)?.retained, false);
  assert.equal(memory.select(scope, null, true)?.value, before);
  assert.equal(memory.select(scope, null, true)?.retained, true);
  assert.equal(memory.select(scope, after, false)?.value, after);
  assert.equal(memory.select(scope, after, false)?.retained, false);
});

test('owner, scene, account, currency and focus changes cannot resurrect another presentation', () => {
  for (let index = 0; index < 5; index++) {
    const memory = createAccountPresentationContinuity<object>(), scope = [{}, {}, {}, {}, {}], value = {};
    memory.select(scope, value, false);
    const changed = [...scope]; changed[index] = {};
    assert.equal(memory.select(changed, null, true), null);
    assert.equal(memory.select(scope, null, true), null);
    memory.select(scope, value, false); memory.clear();
    assert.equal(memory.select(scope, null, true), null);
  }
});

test('failed verification or unavailable scope clears financial display even if work later resumes', () => {
  const memory = createAccountPresentationContinuity<object>(), scope = [{}], value = {};
  memory.select(scope, value, false);
  assert.equal(memory.select(scope, null, false), null);
  assert.equal(memory.select(scope, null, true), null);
  memory.select(scope, value, false);
  assert.equal(memory.select(null, null, true), null);
  assert.equal(memory.select(scope, null, true), null);
});

test('display permit distinguishes known in-flight Bank markers from unresolved or unknown recovery', () => {
  const pending = (patch: object) => accountPresentationPending({ status: 'runtime', value: {
    status: 'ready', busy: true, rows: [], editor: null, recovery: null, bankRecovery: null, ...patch,
  } } as unknown as IntegratedV10Snapshot);
  assert.equal(pending({}), true);
  assert.equal(pending({ status: 'recovering', bankManagement: { status: 'pending' }, bankRecovery: { status: 'prepared' } }), true);
  assert.equal(pending({ status: 'recovering', bankManagement: { status: 'pending' }, bankRecovery: { status: 'committed' } }), true);
  for (const patch of [{ busy: false }, { editor: {} }, { rows: null }, { recovery: { status: 'unknown' } },
    { status: 'closed' }, { bankRecovery: { status: 'unknown' }, bankManagement: { status: 'pending' } },
    { bankRecovery: { status: 'prepared' }, bankManagement: { status: 'settled' } }]) assert.equal(pending(patch), false);
});

test('sheet body and header/footer data stay stable while hidden and clear on scope invalidation', () => {
  const memory = createSheetBodyRetention<object | null>(), scope = [{}], body = Object.freeze({ title: 'Rename Account', name: 'Synthetic Account', footer: 'Save' });
  assert.equal(memory.select(false, null, scope), null);
  assert.equal(memory.select(true, body, scope), body);
  assert.equal(memory.select(false, null, scope), body);
  assert.equal(memory.select(false, { title: 'Account Actions' }, scope), body);
  assert.equal(memory.select(false, null, null), null);
  assert.equal(memory.select(false, null, scope), null);
});
