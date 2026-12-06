import assert from 'node:assert/strict';
import test from 'node:test';
import { BANK_MODE_NAME_MAX_LENGTH, BANK_MODE_TYPES, bankModeAvailability, createBankModeState, updateBankModes, type BankModeKind, type BankModeState } from '../../src/features/accounts/bank-payment-mode-draft';

function add(state: BankModeState, kind: BankModeKind, name: string) {
  let next = updateBankModes(state, { type: 'open' });
  const key = next.editor!.key;
  next = updateBankModes(next, { type: 'kind', key, value: kind });
  assert.equal(next.editor?.kind, kind);
  next = updateBankModes(next, { type: 'name', key, value: name });
  return updateBankModes(next, { type: 'apply', key });
}

test('Bank modes require nonblank names, preserve stable IDs, ignore stale editor callbacks and discard canceled edits', () => {
  let state = updateBankModes(createBankModeState(), { type: 'open' });
  const key = state.editor!.key;
  assert.equal(bankModeAvailability(state).canApply, false);
  state = updateBankModes(state, { type: 'name', key, value: '   ' });
  assert.equal(updateBankModes(state, { type: 'apply', key }), state);
  assert.equal(updateBankModes(state, { type: 'name', key, value: 'x'.repeat(BANK_MODE_NAME_MAX_LENGTH + 1) }), state);
  state = updateBankModes(state, { type: 'name', key, value: '  Daily  ' });
  state = updateBankModes(state, { type: 'apply', key });
  assert.deepEqual(state.items, [{ id: 1, kind: 'debitCard', name: 'Daily' }]);
  state = updateBankModes(state, { type: 'open', id: 1 });
  const editKey = state.editor!.key;
  assert.notEqual(editKey, key);
  assert.equal(updateBankModes(state, { type: 'apply', key }), state);
  state = updateBankModes(state, { type: 'name', key: editKey, value: 'Changed' });
  assert.equal(updateBankModes(state, { type: 'remove', id: 1 }), state);
  state = updateBankModes(state, { type: 'cancel', key: editKey });
  assert.equal(state.items[0].name, 'Daily');
  state = updateBankModes(state, { type: 'open', id: 1 });
  const nextKey = state.editor!.key;
  state = updateBankModes(state, { type: 'name', key: nextKey, value: 'Updated' });
  state = updateBankModes(state, { type: 'apply', key: nextKey });
  assert.deepEqual(state.items, [{ id: 1, kind: 'debitCard', name: 'Updated' }]);
  state = updateBankModes(state, { type: 'remove', id: 1 });
  assert.equal(updateBankModes(state, { type: 'open', id: 1 }), state);
  state = add(state, 'upi', 'UPI nickname');
  assert.equal(state.items[0].id, 2);
});

test('Per-type limits and total capacity apply on edit, add and reassignment', () => {
  let state = createBankModeState();
  for (const { kind, limit } of BANK_MODE_TYPES) {
    for (let i = 0; i < limit; i++) state = add(state, kind, kind + ' ' + (i + 1));
  }
  assert.equal(state.items.length, 8);
  assert.equal(bankModeAvailability(state).canAdd, false);
  assert.equal(updateBankModes(state, { type: 'open' }), state);
  state = updateBankModes(state, { type: 'open', id: 1 });
  const key = state.editor!.key;
  assert.deepEqual(bankModeAvailability(state).availableTypes, ['debitCard']);
  assert.equal(updateBankModes(state, { type: 'kind', key, value: 'upi' }), state);
  state = updateBankModes(state, { type: 'name', key, value: 'Renamed at cap' });
  state = updateBankModes(state, { type: 'apply', key });
  assert.equal(state.items.length, 8);
  assert.equal(state.items[0].name, 'Renamed at cap');
  state = updateBankModes(state, { type: 'remove', id: 4 });
  state = updateBankModes(state, { type: 'open', id: 1 });
  const editKey = state.editor!.key;
  state = updateBankModes(state, { type: 'kind', key: editKey, value: 'upi' });
  state = updateBankModes(state, { type: 'apply', key: editKey });
  assert.equal(state.items.filter(({ kind }) => kind === 'upi').length, 3);
  assert.equal(state.items[0].id, 1);
  state = add(state, 'debitCard', 'Replacement');
  assert.equal(state.items.length, 8);
  assert.equal(state.items.at(-1)?.id, 9);
});
