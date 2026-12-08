import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCashListModel } from '../../src/features/accounts/groups/cash/cash-list-model';
import type { CashListSnapshot } from '../../src/features/accounts/groups/cash/cash-list-controller';
import { isCurrentCashManagementTarget, prepareCashManagementIntent } from '../../src/features/accounts/cash-management-intent';

const fixture = (minorUnits = 0, status: 'active' | 'archived' = 'active') => ({
  account: { id: 'a', name: 'Synthetic Cash', type: 'cash', currency: 'INR', status },
  balance: { currency: 'INR', minorUnits },
});
function snapshot(minorUnits = 0, revision = 1, status: 'active' | 'archived' = 'active'): CashListSnapshot {
  return { read: { status: 'ready', model: buildCashListModel([fixture(minorUnits, status)]) },
    busy: false, revision, management: { status: 'idle' } };
}
function target(current: CashListSnapshot) {
  assert.equal(current.read.status, 'ready');
  const row = current.read.model.active[0];
  assert.ok(row);
  return { row, revision: current.revision };
}

test('Cash management uses the exact displayed row and revision, normalizes rename and requires zero for archive', () => {
  const current = snapshot();
  const displayed = target(current);
  assert.equal(isCurrentCashManagementTarget(displayed, current), true);
  assert.deepEqual(prepareCashManagementIntent(displayed, current, 'rename', '  Wallet Cash  '),
    { kind: 'cash.rename', accountId: 'a', expectedName: 'Synthetic Cash', name: 'Wallet Cash' });
  assert.deepEqual(prepareCashManagementIntent(displayed, current, 'archive', ''),
    { kind: 'cash.archive', accountId: 'a', expectedName: 'Synthetic Cash' });
  assert.equal(prepareCashManagementIntent(displayed, current, 'rename', '  '), null);
  for (const value of [-1, 1, 1234]) {
    const nonzero = snapshot(value);
    assert.equal(prepareCashManagementIntent(target(nonzero), nonzero, 'archive', ''), null);
    assert.ok(prepareCashManagementIntent(target(nonzero), nonzero, 'rename', 'Renamed'));
  }
});

test('stale, replaced, busy, error and archived rows cannot produce a management command', () => {
  const current = snapshot();
  const displayed = target(current);
  for (const changed of [
    { ...current, revision: 2 },
    snapshot(),
    { ...current, busy: true },
    { ...current, read: { status: 'error', model: current.read.model } as const },
    snapshot(0, 1, 'archived'),
  ]) {
    assert.equal(isCurrentCashManagementTarget(displayed, changed), false);
    assert.equal(prepareCashManagementIntent(displayed, changed, 'rename', 'Other'), null);
    assert.equal(prepareCashManagementIntent(displayed, changed, 'archive', ''), null);
  }
});

test('rename intent rejects names over 30 without blocking archive of a legacy name', () => {
  const legacy = 'L'.repeat(60);
  const row = fixture();
  const current: CashListSnapshot = { ...snapshot(), read: { status: 'ready', model: buildCashListModel([{ ...row, account: { ...row.account, name: legacy } }]) } };
  const displayed = target(current);
  const max = 'n'.repeat(30);
  assert.equal(prepareCashManagementIntent(displayed, current, 'rename', max + 'x'), null);
  assert.deepEqual(prepareCashManagementIntent(displayed, current, 'rename', max), { kind: 'cash.rename', accountId: 'a', expectedName: legacy, name: max });
  assert.deepEqual(prepareCashManagementIntent(displayed, current, 'archive', legacy), { kind: 'cash.archive', accountId: 'a', expectedName: legacy });
});
