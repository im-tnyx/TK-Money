import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { planBankLifecycle, prepareBankLifecycle, type BankLifecycleSnapshot } from '../../src/domain/accounts/bank/lifecycle-command';

const account = createAccount({ id: 'bank-a', type: 'bank', name: 'Original', currency: 'INR' });
const state: BankLifecycleSnapshot = { account, balance: createMoney('INR', 0), revision: 0,
  paymentModes: [{ id: 'mode-a', kind: 'upi', name: 'Daily' }, { id: 'mode-b', kind: 'cheque', name: 'Cheque' }] };
const intent = { accountId: account.id, expectedRevision: 0, operationKey: 'synthetic-lifecycle-a' };
const rename = { ...intent, kind: 'bank.rename', name: ' New Bank ' };
const archive = { ...intent, kind: 'bank.archive' };
const add = { ...intent, kind: 'bank.mode.add', mode: { id: 'mode-c', kind: 'upi', name: ' Daily ' } };
const edit = { ...intent, kind: 'bank.mode.edit', mode: { id: 'mode-a', kind: 'debitCard', name: 'Card' } };
const remove = { ...intent, kind: 'bank.mode.delete', modeId: 'mode-a' };

function changed(current: unknown, command: unknown): BankLifecycleSnapshot {
  const result = planBankLifecycle(current, command);
  assert.equal(result.status, 'updated');
  if (result.status !== 'updated') throw new Error('Expected changed candidate');
  return result.snapshot;
}

test('new Bank lifecycle commands normalize metadata, require revision and supplied operation identity', () => {
  assert.deepEqual(prepareBankLifecycle(rename), { ...rename, name: 'New Bank' });
  assert.deepEqual(prepareBankLifecycle(add), { ...add, mode: { ...add.mode, name: 'Daily' } });
  for (const command of [null, { ...rename, expectedRevision: -1 }, { ...rename, expectedRevision: 0.5 },
    { ...rename, expectedRevision: Number.MAX_SAFE_INTEGER + 1 }, { ...rename, operationKey: '' },
    { ...rename, accountId: ' bank-a' }, { ...rename, name: 'x'.repeat(31) }, { ...rename, kind: 'cash.rename' },
    { ...archive, balance: 0 }, { ...add, mode: { ...add.mode, pin: 'fixture' } },
    { ...edit, mode: { ...edit.mode, cardNumber: 'fixture' } }, { ...remove, modeId: '' }]) {
    assert.throws(() => prepareBankLifecycle(command));
  }
});

test('rename changes only current name and revision; unchanged rename does not increment', () => {
  for (const amount of [-1234, 0, 1234]) {
    const before = { ...state, balance: createMoney('INR', amount) };
    const next = changed(before, rename);
    assert.deepEqual(next, { ...before, revision: 1, account: { ...account, name: 'New Bank' } });
    assert.deepEqual(planBankLifecycle(before, { ...rename, name: account.name }), { status: 'unchanged', snapshot: before });
    assert.equal(before.account.name, 'Original');
  }
});

test('archive admits exact zero only, retains modes and blocks later mutations', () => {
  for (const minorUnits of [-1, 1, -12345, 12345]) {
    assert.deepEqual(planBankLifecycle({ ...state, balance: createMoney('INR', minorUnits) }, archive), { status: 'nonzero-balance' });
  }
  const next = changed(state, archive);
  assert.deepEqual(next, { ...state, revision: 1, account: { ...account, status: 'archived' } });
  for (const command of [rename, archive, add, edit, remove]) {
    assert.deepEqual(planBankLifecycle(next, { ...command, expectedRevision: 1 }), { status: 'archived' });
  }
});

test('all commands reject another account or stale revision before changing metadata', () => {
  for (const command of [rename, archive, add, edit, remove]) {
    assert.deepEqual(planBankLifecycle(state, { ...command, accountId: 'other' }), { status: 'stale' });
    assert.deepEqual(planBankLifecycle({ ...state, revision: 1 }, command), { status: 'stale' });
  }
});

test('mode add appends, duplicate nickname is allowed, duplicate identity and per-kind overflow reject', () => {
  const next = changed(state, add);
  assert.deepEqual(next.paymentModes, [...state.paymentModes, { id: 'mode-c', kind: 'upi', name: 'Daily' }]);
  assert.deepEqual(next.account, state.account);
  assert.deepEqual(next.balance, state.balance);
  assert.equal(next.revision, 1);
  assert.deepEqual(planBankLifecycle(state, { ...add, mode: { ...add.mode, id: 'mode-a' } }), { status: 'duplicate-mode' });
  assert.deepEqual(planBankLifecycle(state, { ...add, mode: { ...add.mode, kind: 'cheque' } }), { status: 'mode-limit' });
});

test('mode edit preserves identity and position, enforces target kind capacity and unchanged no-op', () => {
  const next = changed(state, edit);
  assert.deepEqual(next.paymentModes, [edit.mode, state.paymentModes[1]]);
  assert.deepEqual(planBankLifecycle(state, { ...edit, mode: state.paymentModes[0] }), { status: 'unchanged', snapshot: state });
  assert.deepEqual(planBankLifecycle(state, { ...edit, mode: { ...edit.mode, kind: 'cheque' } }), { status: 'mode-limit' });
  assert.deepEqual(planBankLifecycle(state, { ...edit, mode: { ...edit.mode, id: 'absent' } }), { status: 'mode-not-found' });
});

test('mode delete removes only selected metadata and preserves order, balance and account', () => {
  const next = changed(state, remove);
  assert.deepEqual(next, { ...state, revision: 1, paymentModes: [state.paymentModes[1]] });
  assert.deepEqual(planBankLifecycle(state, { ...remove, modeId: 'absent' }), { status: 'mode-not-found' });
});

test('retained evidence rejects malformed snapshots without silently repairing; legacy nicknames remain readable', () => {
  const legacy = { ...state.paymentModes[0], name: 'x'.repeat(31) };
  const next = changed({ ...state, paymentModes: [legacy] }, rename);
  assert.deepEqual(next.paymentModes, [legacy]);
  for (const current of [{ ...state, account: { ...account, type: 'cash' } },
    { ...state, balance: createMoney('USD', 0) }, { ...state, balance: { ...state.balance, extra: 1 } },
    { ...state, account: { ...account, status: 'archived' }, balance: createMoney('INR', -1) },
    { ...state, paymentModes: Array(1) },
    { ...state, paymentModes: [state.paymentModes[0], state.paymentModes[0]] },
    { ...state, paymentModes: [{ ...state.paymentModes[0], name: ' Daily ' }] },
    { ...state, paymentModes: [{ ...state.paymentModes[0], kind: 'unknown' }] }]) {
    assert.throws(() => planBankLifecycle(current, rename));
  }
});

test('updated candidate is deeply detached and frozen and revision exhaustion fails closed', () => {
  const mutable = { ...state, paymentModes: state.paymentModes.map(mode => ({ ...mode })) };
  const command = { ...add, mode: { ...add.mode } };
  const next = changed(mutable, command);
  mutable.paymentModes[0].name = 'Changed';
  command.mode.name = 'Changed';
  assert.equal(next.paymentModes[0].name, 'Daily');
  assert.equal(next.paymentModes[2].name, 'Daily');
  for (const value of [next, next.account, next.balance, next.paymentModes, ...next.paymentModes]) assert.ok(Object.isFrozen(value));
  assert.throws(() => planBankLifecycle({ ...state, revision: Number.MAX_SAFE_INTEGER }, { ...rename, expectedRevision: Number.MAX_SAFE_INTEGER }));
});
