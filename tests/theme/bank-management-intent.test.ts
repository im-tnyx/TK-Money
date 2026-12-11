import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import type { SharedAccountRow } from '../../src/features/accounts/application/shared-account-repository';
import type { SharedRuntimeSnapshot } from '../../src/features/accounts/application/shared-account-runtime';
import { isCurrentBankManagementTarget, prepareBankManagementIntent } from '../../src/features/accounts/bank-management-intent';
import { createSyntheticSharedIdentityFactory } from '../../src/features/accounts/application/synthetic-shared-identity';

function fixture(minorUnits = 0, bankRevision = 3) {
  const row: SharedAccountRow = { account: createAccount({ id: 'bank', type: 'bank', name: 'Synthetic Bank', currency: 'INR' }),
    balance: createMoney('INR', minorUnits), paymentModes: [], bankRevision };
  const current: SharedRuntimeSnapshot = { status: 'ready', busy: false, recovery: null, rows: [row],
    revision: 7, editor: null, management: { status: 'idle' }, bankRecovery: null, bankManagement: { status: 'idle' } };
  return { row, current, target: { row, revision: current.revision } };
}

test('Bank management prepares metadata-only intent from exact displayed row and both revisions', () => {
  const { current, target } = fixture();
  assert.equal(isCurrentBankManagementTarget(target, current), true);
  assert.deepEqual(prepareBankManagementIntent(target, current, 'rename', '  Renamed  '),
    { kind: 'bank.rename', accountId: 'bank', expectedRevision: 3, name: 'Renamed' });
  assert.deepEqual(prepareBankManagementIntent(target, current, 'archive', ''),
    { kind: 'bank.archive', accountId: 'bank', expectedRevision: 3 });
  assert.equal(prepareBankManagementIntent(target, current, 'rename', 'x'.repeat(31)), null);
  assert.equal(prepareBankManagementIntent(target, current, 'rename', ' '), null);
});

test('positive and negative nonzero Bank balances block archive but not rename', () => {
  for (const units of [-12345, -1, 1, 12345]) {
    const { target, current } = fixture(units);
    assert.equal(prepareBankManagementIntent(target, current, 'archive', ''), null);
    assert.ok(prepareBankManagementIntent(target, current, 'rename', 'Renamed'));
  }
});

test('Bank management denies stale/replaced rows, missing capability, recovery, busy and active editor', () => {
  const { row, target, current } = fixture();
  const changed: SharedRuntimeSnapshot[] = [
    { ...current, revision: 8 }, { ...current, rows: [{ ...row }] }, { ...current, rows: null },
    { ...current, bankManagement: undefined }, { ...current, busy: true },
    { ...current, status: 'recovering' }, { ...current, recovery: { status: 'unknown' } },
    { ...current, bankRecovery: { status: 'unknown' } },
    { ...current, editor: { id: 1, attached: true, status: 'idle' } },
  ];
  for (const snapshot of changed) {
    assert.equal(isCurrentBankManagementTarget(target, snapshot), false);
    assert.equal(prepareBankManagementIntent(target, snapshot, 'rename', 'Other'), null);
  }
  for (const invalid of [{ ...row, bankRevision: undefined }, { ...row, bankRevision: -1 },
    { ...row, bankRevision: 0.5 }, { ...row, account: { ...row.account, status: 'archived' as const } }]) {
    assert.equal(isCurrentBankManagementTarget({ row: invalid, revision: 7 }, { ...current, rows: [invalid] }), false);
  }
});

test('synthetic identity uses distinct keys for separate confirmed intents at the same clock', () => {
  const { target, current } = fixture();
  const intent = prepareBankManagementIntent(target, current, 'rename', 'Renamed');
  assert.ok(intent);
  let reads = 0;
  const factory = createSyntheticSharedIdentityFactory(() => { reads++; return new Date('2026-12-09T00:00:00Z'); });
  assert.equal(reads, 0);
  const a = factory.prepareBankMetadata(intent), b = factory.prepareBankMetadata(intent);
  assert.notEqual(a.operationKey, b.operationKey);
  assert.equal(reads, 2);
  assert.deepEqual({ ...a, operationKey: b.operationKey }, b);
  assert.ok(Object.isFrozen(a));
  const injected = { ...intent, operationKey: 'caller-key' };
  assert.throws(() => factory.prepareBankMetadata(injected));
  assert.throws(() => createSyntheticSharedIdentityFactory(() => new Date(NaN)).prepareBankMetadata(intent));
});
