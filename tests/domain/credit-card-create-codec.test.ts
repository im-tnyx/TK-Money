import assert from 'node:assert/strict';
import test from 'node:test';
import { CREDIT_CARD_CREATE_PAYLOAD_VERSION, captureCreditCardCreateSnapshot, captureNewCreditCardCreate,
  decodeCreditCardCreateSnapshot, verifyCreditCardCreateEvidence, verifyCreditCardCreateReplay } from '../../src/domain/accounts/credit-card/create-codec';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import { projectCardOpeningHistory } from '../../src/domain/ledger/card-opening-history';

const opening = { eventId: 'card-event', entryId: 'card-entry', operationKey: 'card-opening', recordedAt: '2026-12-09T00:00:00.000Z' };
const card: CreditCardCreateCommand = { kind: 'credit-card', accountId: 'card', name: ' Card ', currency: 'INR',
  creditLimit: '1000', availableLimit: { amount: '750.1', observedAt: '2026-12-08T12:00:00.000Z', source: 'manual-confirmed' },
  billingDay: 31, dueDay: 1, confirmedOpeningDebt: '12.34', effectiveDate: '2026-12-09',
  operationKey: 'card-create', opening };

test('Credit Card v3 snapshot freezes exact canonical command and full integer payload bytes', () => {
  const value = captureNewCreditCardCreate(card);
  assert.equal(CREDIT_CARD_CREATE_PAYLOAD_VERSION, 3);
  assert.equal(value.json, '{"kind":"credit-card","accountId":"card","name":"Card","currency":"INR","creditLimit":"1000.00","availableLimit":{"amount":"750.10","observedAt":"2026-12-08T12:00:00.000Z","source":"manual-confirmed"},"billingDay":31,"dueDay":1,"confirmedOpeningDebt":"12.34","effectiveDate":"2026-12-09","operationKey":"card-create","opening":{"eventId":"card-event","entryId":"card-entry","operationKey":"card-opening","recordedAt":"2026-12-09T00:00:00.000Z"}}');
  assert.equal(value.canonicalPayload, '{"version":3,"kind":"credit-card","accountId":"card","name":"Card","currency":"INR","creditLimitMinorUnits":100000,"availableLimit":{"minorUnits":75010,"observedAt":"2026-12-08T12:00:00.000Z","source":"manual-confirmed"},"billingDay":31,"dueDay":1,"confirmedOpeningDebtMinorUnits":1234,"effectiveDate":"2026-12-09","operationKey":"card-create","opening":{"eventId":"card-event","entryId":"card-entry","operationKey":"card-opening","recordedAt":"2026-12-09T00:00:00.000Z"}}');
  assert.equal(value.plan.opening?.entries[0].money.minorUnits, -1234);
  assert.deepEqual(decodeCreditCardCreateSnapshot(3, value.json), value);
  assert.deepEqual(verifyCreditCardCreateEvidence(3, value.canonicalPayload, value.json), value);
});

test('Equivalent decimal text and normalized names match the same exact retained command', () => {
  const first = captureNewCreditCardCreate(card);
  const same = { ...card, name: 'Card', creditLimit: '01000.0', availableLimit: { ...card.availableLimit, amount: '750.10' } };
  assert.equal(captureNewCreditCardCreate(same).json, first.json);
  assert.deepEqual(verifyCreditCardCreateReplay(3, first.canonicalPayload, first.json, same), first);
});

test('Every creation fact or identity is part of exact replay comparison', () => {
  const value = captureNewCreditCardCreate(card);
  const changed = [{ ...card, accountId: 'other' }, { ...card, operationKey: 'other' }, { ...card, name: 'Other' },
    { ...card, currency: 'USD' }, { ...card, creditLimit: '1001' }, { ...card, availableLimit: { ...card.availableLimit, amount: '750.11' } },
    { ...card, availableLimit: { ...card.availableLimit, observedAt: '2026-12-08T12:01:00.000Z' } },
    { ...card, billingDay: 30 }, { ...card, dueDay: 2 }, { ...card, confirmedOpeningDebt: '12.35' },
    { ...card, effectiveDate: '2026-12-08' }, { ...card, opening: { ...opening, eventId: 'other' } },
    { ...card, opening: { ...opening, entryId: 'other' } }, { ...card, opening: { ...opening, operationKey: 'other' } },
    { ...card, opening: { ...opening, recordedAt: '2026-12-09T00:01:00.000Z' } }];
  for (const input of changed) {
    const next = captureNewCreditCardCreate(input);
    assert.notEqual(next.json, value.json);
    assert.notEqual(next.canonicalPayload, value.canonicalPayload);
    assert.throws(() => verifyCreditCardCreateReplay(3, value.canonicalPayload, value.json, input), /replay conflict/);
    assert.throws(() => verifyCreditCardCreateEvidence(3, next.canonicalPayload, value.json), /payload mismatch/);
  }
});

test('Zero opening has exact receipt evidence and does not infer debt from availability', () => {
  const zero = captureNewCreditCardCreate({ ...card, confirmedOpeningDebt: '0', opening: null });
  assert.equal(zero.command.confirmedOpeningDebt, '0.00');
  assert.equal(zero.plan.opening, null);
  assert.equal(zero.command.opening, null);
  assert.equal(JSON.parse(zero.canonicalPayload).confirmedOpeningDebtMinorUnits, 0);
  assert.deepEqual(verifyCreditCardCreateReplay(3, zero.canonicalPayload, zero.json,
    { ...card, confirmedOpeningDebt: '0.00', opening: null }), zero);
  assert.throws(() => verifyCreditCardCreateReplay(3, zero.canonicalPayload, zero.json, card), /replay conflict/);
  const missing: Record<string, unknown> = { ...card, opening: null };
  delete missing.confirmedOpeningDebt;
  assert.throws(() => captureNewCreditCardCreate(missing));
});

test('Retained decoding stays separate from current name and amount admission caps', () => {
  const historical = { ...card, name: 'x'.repeat(31), creditLimit: '90071992547409.91',
    availableLimit: { ...card.availableLimit, amount: '0.01' }, confirmedOpeningDebt: '90071992547409.91' };
  assert.throws(() => captureNewCreditCardCreate(historical));
  const value = captureCreditCardCreateSnapshot(historical);
  assert.equal(value.plan.metadata.creditLimit.minorUnits, Number.MAX_SAFE_INTEGER);
  assert.equal(value.plan.opening?.entries[0].money.minorUnits, Number.MIN_SAFE_INTEGER);
  assert.deepEqual(verifyCreditCardCreateReplay(3, value.canonicalPayload, value.json, historical), value);
  for (const input of [{ ...historical, confirmedOpeningDebt: '90071992547409.92' },
    { ...card, creditLimit: '0' }, { ...card, confirmedOpeningDebt: '-1' },
    { ...card, confirmedOpeningDebt: '1000.01' }, { ...card, availableLimit: { ...card.availableLimit, amount: '1000.01' } }]) {
    assert.throws(() => captureCreditCardCreateSnapshot(input));
  }
});

test('Wrong versions, alternate encodings and duplicate JSON keys fail closed', () => {
  const value = captureNewCreditCardCreate(card);
  for (const version of [1, 2, 4, '3', null]) assert.throws(() => decodeCreditCardCreateSnapshot(version, value.json));
  for (const json of [null, {}, '', 'null', '[1]', value.json + '\n', ' ' + value.json,
    value.json.replace('"1000.00"', '"1000"'), value.json.replace('"Card"', '" Card "'),
    value.json.replace('"accountId":"card"', '"accountId":"other","accountId":"card"'),
    value.json.replace('"kind":"credit-card","accountId":"card"', '"accountId":"card","kind":"credit-card"'),
    value.json.replace('"dueDay":1', '"dueDay":1.0'),
    value.json.replace('"billingDay":31', '"billingDay":31,"pin":"synthetic"')]) {
    assert.throws(() => decodeCreditCardCreateSnapshot(3, json));
  }
  for (const payload of [null, {}, '', value.canonicalPayload + ' ', value.canonicalPayload.replace('"version":3', '"version":2')]) {
    assert.throws(() => verifyCreditCardCreateEvidence(3, payload, value.json));
  }
});

test('Exact retained structure still rejects invalid source, date, currency, event shape and secrets', () => {
  for (const input of [{ ...card, currency: 'JPY' }, { ...card, dueDay: 32 }, { ...card, effectiveDate: '2026-02-29' },
    { ...card, availableLimit: { ...card.availableLimit, source: 'automatic' } },
    { ...card, availableLimit: { ...card.availableLimit, observedAt: '2026-12-08' } },
    { ...card, opening: { ...opening, operationKey: card.operationKey } },
    { ...card, opening: null }, { ...card, confirmedOpeningDebt: '0' }, { ...card, cvv: 'synthetic' },
    { ...card, availableLimit: { ...card.availableLimit, issuerLogin: 'synthetic' } }]) {
    assert.throws(() => captureCreditCardCreateSnapshot(input));
  }
});

test('Capture is deeply immutable and detached from all mutable command inputs', () => {
  const input = { ...card, opening: { ...opening }, availableLimit: { ...card.availableLimit } };
  const value = captureNewCreditCardCreate(input);
  input.name = 'Changed'; input.opening.eventId = 'Changed'; input.availableLimit.amount = '0';
  assert.equal(value.command.name, 'Card');
  assert.equal(value.command.opening?.eventId, 'card-event');
  assert.equal(value.command.availableLimit.amount, '750.10');
  assert.ok(value.plan.opening);
  for (const item of [value, value.command, value.command.opening, value.command.availableLimit, value.plan,
    value.plan.account, value.plan.metadata, value.plan.metadata.creditLimit, value.plan.metadata.availableLimit,
    value.plan.metadata.availableLimit.amount, value.plan.opening, value.plan.opening.header, value.plan.opening.entries,
    value.plan.opening.entries[0], value.plan.opening.entries[0].money]) assert.ok(Object.isFrozen(item));
});

test('All v3 currencies round-trip exact two-decimal boundaries and feed mixed opening projection', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
    const value = captureNewCreditCardCreate({ ...card, currency, creditLimit: '9999999.99',
      availableLimit: { ...card.availableLimit, amount: '0.01' }, confirmedOpeningDebt: '9999999.99' });
    const { plan } = verifyCreditCardCreateEvidence(3, value.canonicalPayload, value.json);
    assert.equal(value.command.creditLimit, '9999999.99');
    assert.equal(value.command.availableLimit.amount, '0.01');
    assert.ok(plan.opening);
    const history = projectCardOpeningHistory([plan.account], [plan.opening],
      [{ account: plan.account, operationKey: plan.operationKey, opening: plan.opening }]);
    assert.deepEqual(history.accounts[0].balance, { currency, minorUnits: -999999999 });
    assert.equal(history.currencies[0].income.minorUnits, 0);
    assert.equal(history.currencies[0].expense.minorUnits, 0);
  }
});
