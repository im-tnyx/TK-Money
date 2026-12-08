import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareBankCreate, type BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import { BANK_MODE_TYPES, prepareBankPaymentModes } from '../../src/domain/accounts/bank/payment-modes';
import { planNewAccountOpening } from '../../src/domain/ledger/opening';
import { projectLedgerBalances } from '../../src/domain/ledger/balance';

const opening = { eventId: 'synthetic-event', entryId: 'synthetic-entry', operationKey: 'synthetic-opening', recordedAt: '2026-12-08T00:00:00.000Z' } as const;
const bank: BankCreateCommand = { kind: 'bank', name: ' Test Bank ', currency: 'INR', openingAmount: '-12.34',
  effectiveDate: '2026-12-08', operationKey: 'synthetic-create', accountId: 'synthetic-account', opening,
  paymentModes: [{ id: 'synthetic-mode-1', name: ' Daily ', kind: 'upi' }] };

test('Bank command preserves the signed opening and normalized mode metadata without mutating the input', () => {
  const plan = prepareBankCreate(bank);
  assert.deepEqual(plan.account, { id: bank.accountId, name: 'Test Bank', type: 'bank', currency: 'INR', status: 'active' });
  assert.deepEqual(plan.amount, { currency: 'INR', minorUnits: -1234 });
  assert.deepEqual(plan.opening, { ...opening, effectiveDate: bank.effectiveDate });
  assert.deepEqual(plan.paymentModes, [{ id: 'synthetic-mode-1', name: 'Daily', kind: 'upi' }]);
  assert.equal(bank.name, ' Test Bank ');
  assert.equal(bank.paymentModes[0].name, ' Daily ');
});

test('Bank positive and negative openings use the existing planner, never income or expense', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
    for (const openingAmount of ['9999999.99', '-9999999.99']) {
      const prepared = prepareBankCreate({ ...bank, currency, openingAmount });
      const { id, name, type } = prepared.account;
      const result = planNewAccountOpening({ id, name, type, currency }, prepared.amount, prepared.opening, [], []);
      assert.ok(result.opening);
      const projection = projectLedgerBalances([result.account], [result.opening]);
      assert.equal(result.opening.header.kind, 'opening');
      assert.equal(result.opening.entries.length, 1);
      assert.deepEqual(projection.accounts[0].balance, prepared.amount);
      assert.equal(projection.currencies[0].income.minorUnits, 0);
      assert.equal(projection.currencies[0].expense.minorUnits, 0);
    }
  }
});

test('Bank zero opening uses explicit null metadata and accepts no linked modes', () => {
  for (const openingAmount of ['0', '0.00', '-0.00']) {
    const prepared = prepareBankCreate({ ...bank, openingAmount, opening: null, paymentModes: [] });
    assert.equal(prepared.amount.minorUnits, 0);
    assert.equal(prepared.opening, null);
    assert.deepEqual(prepared.paymentModes, []);
  }
  assert.throws(() => prepareBankCreate({ ...bank, openingAmount: '0', opening }));
  assert.throws(() => prepareBankCreate({ ...bank, opening: null }));
});

test('Bank new command rejects malformed, partial, out-of-range and non-native precision amounts', () => {
  for (const openingAmount of ['', ' ', '-', '.', '1.', '+1', '1e3', '10,000', '00000000', '0.001', '10000000', '-10000000', '1\n']) {
    assert.throws(() => prepareBankCreate({ ...bank, openingAmount }));
  }
  assert.throws(() => prepareBankCreate({ ...bank, currency: 'JPY' }));
});

test('Bank creation validates exact fields, names, supplied identities and dates', () => {
  for (const input of [null, { ...bank, kind: 'cash' }, { ...bank, balance: 100 }, { ...bank, name: ' ' },
    { ...bank, name: 'x'.repeat(31) }, { ...bank, accountId: '' }, { ...bank, operationKey: ' bad' },
    { ...bank, effectiveDate: '2026-02-29' }, { ...bank, opening: { ...opening, recordedAt: '2026-12-08T00:00:00Z' } },
    { ...bank, opening: { ...opening, operationKey: bank.operationKey } }, { ...bank, opening: { ...opening, secret: 'synthetic' } }]) {
    assert.throws(() => prepareBankCreate(input));
  }
});

test('Bank modes retain current catalog limits, order, and duplicate nickname behavior', () => {
  const modes = BANK_MODE_TYPES.flatMap(({ kind, limit }) => Array.from({ length: limit }, (_, index) =>
    ({ id: kind + ':' + index, name: 'Same nickname', kind })));
  assert.equal(modes.length, 8);
  assert.deepEqual(prepareBankPaymentModes(modes), modes);
  for (const { kind, limit } of BANK_MODE_TYPES) {
    assert.throws(() => prepareBankPaymentModes(Array.from({ length: limit + 1 }, (_, index) =>
      ({ id: 'mode:' + index, name: 'Test', kind }))));
  }
  assert.throws(() => prepareBankPaymentModes([...modes, { id: 'overflow', name: 'Test', kind: 'upi' }]));
});

test('Bank mode records reject duplicate IDs, unsupported kinds, credentials fields and invalid names', () => {
  const mode = { id: 'mode:1', name: 'Test', kind: 'upi' };
  for (const input of [null, {}, [undefined], Array(1), [mode, { ...mode, kind: 'debitCard' }],
    [{ ...mode, id: 1 }], [{ ...mode, id: ' ' }], [{ ...mode, kind: 'creditCard' }],
    [{ ...mode, name: ' ' }], [{ ...mode, name: 'x'.repeat(31) }], [{ ...mode, name: 'x\n' }],
    [{ ...mode, pin: 'synthetic' }], [{ ...mode, upiId: 'synthetic' }], [{ ...mode, cardNumber: 'synthetic' }]]) {
    assert.throws(() => prepareBankPaymentModes(input));
  }
});

test('Bank prepared candidate is a detached deeply frozen snapshot', () => {
  const mutableOpening: Record<keyof typeof opening, string> = { ...opening };
  const mutable = { ...bank, opening: mutableOpening, paymentModes: [{ id: 'mode:1', name: 'Test', kind: 'upi' }] };
  const plan = prepareBankCreate(mutable);
  mutable.paymentModes[0].name = 'Changed';
  mutable.opening.eventId = 'Changed';
  assert.equal(plan.paymentModes[0].name, 'Test');
  assert.equal(plan.opening?.eventId, opening.eventId);
  for (const value of [plan, plan.account, plan.amount, plan.opening, plan.paymentModes, plan.paymentModes[0]]) assert.ok(Object.isFrozen(value));
});
