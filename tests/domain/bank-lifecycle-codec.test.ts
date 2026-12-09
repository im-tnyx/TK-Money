import assert from 'node:assert/strict';
import test from 'node:test';
import { captureBankLifecycleSnapshot, captureNewBankLifecycle, decodeBankLifecycleSnapshot } from '../../src/domain/accounts/bank/lifecycle-codec';

const intent = { accountId: 'bank-a', operationKey: 'operation-a', expectedRevision: 0 };
const rename = { ...intent, kind: 'bank.rename', name: ' New Bank ' };
const add = { ...intent, kind: 'bank.mode.add', mode: { id: 'mode-a', kind: 'upi', name: ' Daily ' } };

test('lifecycle v1 captures exact stable normalized bytes and detaches nested input', () => {
  const captured = captureNewBankLifecycle(add);
  assert.equal(captured.json, '{"accountId":"bank-a","operationKey":"operation-a","expectedRevision":0,"kind":"bank.mode.add","mode":{"id":"mode-a","name":"Daily","kind":"upi"}}');
  assert.deepEqual(decodeBankLifecycleSnapshot(1, captured.json), captured);
  const mutable = { ...add, mode: { ...add.mode } };
  const frozen = captureNewBankLifecycle(mutable);
  mutable.mode.name = 'changed';
  assert.equal(frozen.json, captured.json);
  assert.ok(Object.isFrozen(frozen) && Object.isFrozen(frozen.command));
  if (frozen.command.kind !== 'bank.mode.add') throw new Error('Unexpected mode kind');
  assert.ok(Object.isFrozen(frozen.command.mode));
});

test('new raw name limit is separate from matching retained canonical metadata', () => {
  const padded = { ...rename, name: ' '.repeat(31) + 'New Bank' };
  assert.throws(() => captureNewBankLifecycle(padded));
  assert.equal(captureBankLifecycleSnapshot(padded).json, captureNewBankLifecycle(rename).json);
});

test('lifecycle decoder rejects unsupported version, noncanonical bytes, extra fields and invalid shapes', () => {
  const { json } = captureNewBankLifecycle(rename);
  for (const bad of [' ' + json, json + '\n', JSON.stringify(rename), json.replace('"expectedRevision":0', '"expectedRevision":-0'),
    json.replace('"name":"New Bank"', '"name":"New Bank","balance":0')]) assert.throws(() => decodeBankLifecycleSnapshot(1, bad));
  for (const version of [0, 2, '1', null]) assert.throws(() => decodeBankLifecycleSnapshot(version, json));
  for (const input of [{ ...rename, name: 'x'.repeat(31) }, { ...rename, accountId: ' bank-a' }, { ...rename, expectedRevision: 0.5 },
    { ...add, mode: { ...add.mode, kind: 'card' } }, { ...add, mode: { ...add.mode, pin: 'fixture' } },
    { ...intent, kind: 'bank.restore' }]) assert.throws(() => captureBankLifecycleSnapshot(input));
});
