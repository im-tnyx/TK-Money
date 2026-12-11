import assert from 'node:assert/strict';
import test from 'node:test';
import { BANK_CREATE_PAYLOAD_VERSION, captureNewBankCreate, decodeBankCreateSnapshot, verifyBankCreateEvidence } from '../../src/domain/accounts/bank/create-codec';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';

const opening = { eventId: 'event:b', entryId: 'entry:b', operationKey: 'opening:b', recordedAt: '2026-12-08T00:00:00.000Z' };
const command: BankCreateCommand = { kind: 'bank', name: ' Bank ', currency: 'INR', openingAmount: '-01.2',
  effectiveDate: '2026-12-08', operationKey: 'create:b', accountId: 'account:b', opening,
  paymentModes: [{ id: 'mode:1', name: ' First ', kind: 'upi' }, { id: 'mode:2', name: 'Second', kind: 'debitCard' }] };

test('Bank v2 pins exact semantic payload and canonical signed full command', () => {
  const value = captureNewBankCreate(command);
  assert.equal(BANK_CREATE_PAYLOAD_VERSION, 2);
  assert.equal(value.canonicalPayload, '{"kind":"bank","name":"Bank","currency":"INR","openingMinorUnits":-120,"effectiveDate":"2026-12-08","paymentModes":[{"kind":"upi","name":"First"},{"kind":"debitCard","name":"Second"}]}');
  assert.equal(value.json, '{"kind":"bank","name":"Bank","currency":"INR","openingAmount":"-1.20","effectiveDate":"2026-12-08","operationKey":"create:b","accountId":"account:b","opening":{"eventId":"event:b","entryId":"entry:b","operationKey":"opening:b","recordedAt":"2026-12-08T00:00:00.000Z"},"paymentModes":[{"id":"mode:1","name":"First","kind":"upi"},{"id":"mode:2","name":"Second","kind":"debitCard"}]}');
  assert.deepEqual(decodeBankCreateSnapshot(2, value.json), value);
  assert.deepEqual(verifyBankCreateEvidence(2, value.canonicalPayload, value.json), value);
});

test('signed round trips in all currencies, zero has canonical unsigned amount and null opening', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
    for (const openingAmount of ['9999999.99', '-9999999.99', '-0.00', '0']) {
      const isZero = openingAmount === '-0.00' || openingAmount === '0';
      const value = captureNewBankCreate({ ...command, currency, openingAmount, opening: isZero ? null : opening });
      assert.equal(value.command.openingAmount, isZero ? '0.00' : openingAmount);
      assert.deepEqual(decodeBankCreateSnapshot(2, value.json), value);
      if (isZero) assert.equal(value.plan.opening, null);
    }
  }
});

test('semantic replay excludes generated identities; pending snapshot binds identities and order', () => {
  const first = captureNewBankCreate(command);
  const changed = captureNewBankCreate({ ...command, accountId: 'account:other',
    opening: { ...opening, eventId: 'other-event' },
    paymentModes: command.paymentModes.map((mode, i) => ({ ...mode, id: 'other:' + i })) });
  assert.equal(changed.canonicalPayload, first.canonicalPayload);
  assert.notEqual(changed.json, first.json);
  const reordered = captureNewBankCreate({ ...command, paymentModes: [...command.paymentModes].reverse() });
  assert.notEqual(reordered.canonicalPayload, first.canonicalPayload);
  assert.throws(() => verifyBankCreateEvidence(2, first.canonicalPayload, reordered.json));
});

test('versioned structural decoder rejects noncanonical bytes, unknown versions and fields', () => {
  const value = captureNewBankCreate(command);
  for (const version of [1, 3, '2', null]) assert.throws(() => decodeBankCreateSnapshot(version, value.json));
  for (const json of [null, '', '{', ' ' + value.json, value.json + '\n',
    value.json.replace('"kind":"bank"', '"kind":"cash"'),
    value.json.replace('"kind":"bank"', '"kind":"bank","kind":"bank"'),
    value.json.replace('"openingAmount":"-1.20"', '"openingAmount":"-01.20"'),
    value.json.replace('"id":"mode:1"', '"id":"mode:2"'),
    value.json.replace('"kind":"upi"', '"kind":"unknown"'),
    value.json.replace('"name":"First"', '"name":"First","pin":"fixture"')]) assert.throws(() => decodeBankCreateSnapshot(2, json));
  assert.throws(() => verifyBankCreateEvidence(2, value.canonicalPayload + ' ', value.json));
});

test('structural decoding does not reapply current new-name and amount caps; not proof of admission', () => {
  const value = captureNewBankCreate(command);
  const old = { ...value.command, name: 'x'.repeat(31), openingAmount: '-10000000.00' };
  const decoded = decodeBankCreateSnapshot(2, JSON.stringify(old));
  assert.equal(decoded.plan.amount.minorUnits, -1000000000);
  assert.equal(decoded.command.name, old.name);
  assert.throws(() => captureNewBankCreate(old));
  assert.throws(() => decodeBankCreateSnapshot(2, JSON.stringify({ ...old, openingAmount: '90071992547409.92' })));
});

test('decoded evidence remains detached and frozen including mode records', () => {
  const value = decodeBankCreateSnapshot(2, captureNewBankCreate(command).json);
  for (const item of [value, value.command, value.plan, value.plan.account, value.plan.amount, value.plan.opening,
    value.command.opening, value.command.paymentModes, value.command.paymentModes[0]]) assert.ok(Object.isFrozen(item));
});
