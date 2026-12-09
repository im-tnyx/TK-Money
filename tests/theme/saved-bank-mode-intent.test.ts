import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { getSavedBankModeTarget, prepareSavedBankModeIntent } from '../../src/features/accounts/saved-bank-mode-intent';
import { createSyntheticSharedIdentityFactory } from '../../src/features/accounts/application/synthetic-shared-identity';
import type { SharedRuntimeSnapshot } from '../../src/features/accounts/application/shared-account-runtime';
import type { SharedAccountRow } from '../../src/features/accounts/application/shared-account-repository';

function fixture() {
  const row: SharedAccountRow = { account: createAccount({ id: 'bank', type: 'bank', name: 'Synthetic Bank', currency: 'INR' }),
    balance: createMoney('INR', -1234), bankRevision: 2,
    paymentModes: [{ id: 'upi-a', name: 'Daily', kind: 'upi' }, { id: 'cheque-a', name: 'Cheque', kind: 'cheque' }] };
  const current: SharedRuntimeSnapshot = { status: 'ready', busy: false, rows: [row], revision: 4, recovery: null, editor: null,
    management: { status: 'idle' }, bankRecovery: null, bankManagement: { status: 'idle' } };
  const history = { ...row, movements: [] };
  const target = getSavedBankModeTarget(history, current, 4);
  assert.ok(target);
  return { current, row, history, target };
}

test('saved mode intents preserve durable ID and normalize names without accepting an Add ID', () => {
  const { current, target } = fixture();
  const base = { accountId: 'bank', expectedRevision: 2 };
  assert.deepEqual(prepareSavedBankModeIntent(target, current, { kind: 'add', name: ' Daily ', modeKind: 'upi' }),
    { ...base, kind: 'bank.mode.add', mode: { name: 'Daily', kind: 'upi' } });
  assert.deepEqual(prepareSavedBankModeIntent(target, current, { kind: 'edit', modeId: 'upi-a', name: 'Card', modeKind: 'debitCard' }),
    { ...base, kind: 'bank.mode.edit', mode: { id: 'upi-a', name: 'Card', kind: 'debitCard' } });
  assert.deepEqual(prepareSavedBankModeIntent(target, current, { kind: 'delete', modeId: 'cheque-a' }),
    { ...base, kind: 'bank.mode.delete', modeId: 'cheque-a' });
});

test('saved mode capacity excludes the edited ID, rejects other-kind saturation and invalid names or missing IDs', () => {
  const { current, target } = fixture();
  for (const action of [
    { kind: 'add', name: 'Extra', modeKind: 'cheque' },
    { kind: 'edit', modeId: 'upi-a', name: 'Extra', modeKind: 'cheque' },
    { kind: 'add', name: ' ', modeKind: 'upi' },
    { kind: 'add', name: 'x'.repeat(31), modeKind: 'upi' },
    { kind: 'delete', modeId: 'missing' },
  ] as const) assert.equal(prepareSavedBankModeIntent(target, current, action), null);
  assert.ok(prepareSavedBankModeIntent(target, current, { kind: 'edit', modeId: 'cheque-a', name: 'Renamed', modeKind: 'cheque' }));
});

test('saved mode target denies stale history, V3, recovery, editor, and reordered modes', () => {
  const { current, history, target, row } = fixture();
  assert.equal(getSavedBankModeTarget(history, current, 3), null);
  assert.equal(getSavedBankModeTarget({ ...history, bankRevision: 1 }, current, 4), null);
  assert.equal(getSavedBankModeTarget({ ...history, paymentModes: [...history.paymentModes].reverse() }, current, 4), null);
  assert.equal(getSavedBankModeTarget({ ...history, balance: createMoney('INR', 0) }, current, 4), null);
  for (const changed of [{ ...current, busy: true }, { ...current, bankManagement: undefined },
    { ...current, bankRecovery: { status: 'unknown' as const } }, { ...current, rows: [{ ...row }] }]) {
    assert.equal(prepareSavedBankModeIntent(target, changed, { kind: 'delete', modeId: 'upi-a' }), null);
  }
  assert.equal(getSavedBankModeTarget(history, { ...current, bankManagement: undefined }, 4), null);
});

test('owner mode identity allocation is purpose-scoped and only Add generates a durable mode ID', () => {
  const { current, target } = fixture();
  const factory = createSyntheticSharedIdentityFactory(() => new Date('2026-12-09T00:00:00Z'));
  const add = prepareSavedBankModeIntent(target, current, { kind: 'add', name: 'Card', modeKind: 'debitCard' });
  const edit = prepareSavedBankModeIntent(target, current, { kind: 'edit', modeId: 'upi-a', name: 'Card', modeKind: 'debitCard' });
  const remove = prepareSavedBankModeIntent(target, current, { kind: 'delete', modeId: 'upi-a' });
  assert.ok(add && edit && remove);
  const first = factory.prepareBankPaymentMode(add), second = factory.prepareBankPaymentMode(add);
  assert.equal(first.kind, 'bank.mode.add'); assert.equal(second.kind, 'bank.mode.add');
  if (first.kind !== 'bank.mode.add' || second.kind !== 'bank.mode.add') throw new Error('Expected Add');
  assert.notEqual(first.mode.id, second.mode.id);
  assert.notEqual(first.operationKey, second.operationKey);
  const edited = factory.prepareBankPaymentMode(edit), deleted = factory.prepareBankPaymentMode(remove);
  assert.equal(edited.kind, 'bank.mode.edit'); assert.equal(deleted.kind, 'bank.mode.delete');
  if (edited.kind !== 'bank.mode.edit' || deleted.kind !== 'bank.mode.delete') throw new Error('Expected exact mode');
  assert.equal(edited.mode.id, 'upi-a'); assert.equal(deleted.modeId, 'upi-a');
  if (add.kind !== 'bank.mode.add') throw new Error('Expected Add intent');
  const injected = { ...add, mode: { ...add.mode, id: 'caller-id' } };
  assert.throws(() => factory.prepareBankPaymentMode(injected));
});
