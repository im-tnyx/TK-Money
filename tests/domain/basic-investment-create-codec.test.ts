import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION,
  prepareBasicInvestmentOpening } from '../../src/domain/accounts/investment/basic-opening';
import { BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, captureNewBasicInvestmentCreate, captureBasicInvestmentCreateSnapshot,
  decodeBasicInvestmentCreateSnapshot, verifyBasicInvestmentCreateEvidence, verifyBasicInvestmentCreateReplay } from '../../src/domain/accounts/investment/create-codec';
import { captureRetainedInvestmentEnteredTerms } from '../../src/domain/accounts/investment/entered-terms';

const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });
const terms = { name: 'Synthetic Investment', currency: 'INR', amount: '100000.25',
  startDate: '2025-12-09', tenure: '36' };
const effectiveDate = '2026-12-09';
const opening = { eventId: 'investment-event', entryId: 'investment-entry',
  operationKey: 'opening:investment', recordedAt: '2026-12-09T08:00:00.000Z' };

function command(patch: Partial<typeof terms> = {}, date = effectiveDate, event: typeof opening | null = opening) {
  const entered = { ...terms, ...patch };
  const preview = prepareBasicInvestmentOpening({ model: BASIC_INVESTMENT_OPENING_MODEL, terms: entered, asOf: date });
  assert.equal(preview.status, 'confirmation-required');
  return { kind: 'investment', payloadVersion: BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, accountId: 'investment',
    ...entered, model: BASIC_INVESTMENT_OPENING_MODEL, effectiveDate: date,
    confirmation: { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:investment', opening: event };
}
const base = () => command();
const saved = () => captureNewBasicInvestmentCreate(base());

test('Investment v7 plans exactly one positive opening entry on the effective date, with no inferred flows', () => {
  const snapshot = saved(), { account, baseline, opening: event } = snapshot.plan;
  assert.equal(snapshot.payloadVersion, 7);
  assert.deepEqual(account, { id: 'investment', name: terms.name, type: 'investment', currency: 'INR', status: 'active' });
  assert.deepEqual(baseline.openingAmount, money(10000025));
  assert.equal(baseline.basis, 'user-attested-recorded-position');
  assert.equal(snapshot.plan.terms.startDate, '2025-12-09');
  assert.equal(snapshot.plan.terms.tenureMonths, 36);
  assert.deepEqual(event, { header: { id: opening.eventId, kind: 'opening', effectiveDate,
    recordedAt: opening.recordedAt, operationKey: opening.operationKey },
    entries: [{ id: opening.entryId, eventId: opening.eventId, accountId: account.id, money: money(10000025) }] });
  assert.equal(snapshot.command.amount, '100000.25');
  for (const field of ['balance', 'openingAmount', 'marketValue', 'profit', 'fundingAccountId', 'maturityDate']) {
    assert.equal(Object.hasOwn(snapshot.command, field), false);
  }
  assert.equal(Object.hasOwn(snapshot.plan, 'events'), false);
});

test('Confirmed explicit zero creates an active candidate with no opening event', () => {
  const snapshot = captureNewBasicInvestmentCreate(command({ amount: '0', tenure: '' }, effectiveDate, null));
  assert.equal(snapshot.plan.account.status, 'active');
  assert.equal(snapshot.plan.opening, null);
  assert.deepEqual(snapshot.plan.baseline.openingAmount, money(0));
  assert.equal(snapshot.plan.baseline.requiresOpeningEvent, false);
  assert.equal(snapshot.command.amount, '0.00');
  assert.throws(() => captureNewBasicInvestmentCreate(command({ amount: '0' })));
  assert.throws(() => captureNewBasicInvestmentCreate(command({}, effectiveDate, null)));
  assert.deepEqual(decodeBasicInvestmentCreateSnapshot(7, snapshot.json), snapshot);
});

test('Canonical command, independent evidence and replay round trip exactly', () => {
  const snapshot = saved();
  assert.equal(snapshot.json, JSON.stringify(snapshot.command));
  assert.deepEqual(captureBasicInvestmentCreateSnapshot(snapshot.command), snapshot);
  assert.deepEqual(decodeBasicInvestmentCreateSnapshot(7, snapshot.json), snapshot);
  assert.deepEqual(verifyBasicInvestmentCreateEvidence(7, snapshot.canonicalPayload, snapshot.json), snapshot);
  assert.deepEqual(verifyBasicInvestmentCreateReplay(7, snapshot.canonicalPayload, snapshot.json, base()), snapshot);
  const payload = JSON.parse(snapshot.canonicalPayload);
  assert.deepEqual(payload.baseline, { openingMinorUnits: 10000025, requiresOpeningEvent: true });
  assert.deepEqual(payload.terms, snapshot.plan.terms);
});

test('Equivalent name, amount and tenure text normalize; absent tenure is not explicit zero', () => {
  const snapshot = saved();
  const equivalent = command({ name: ' Synthetic Investment ', amount: '0100000.25', tenure: '036' });
  assert.deepEqual(captureNewBasicInvestmentCreate(equivalent), snapshot);
  assert.deepEqual(verifyBasicInvestmentCreateReplay(7, snapshot.canonicalPayload, snapshot.json, equivalent), snapshot);
  const blank = captureNewBasicInvestmentCreate(command({ tenure: '' }));
  const zero = captureNewBasicInvestmentCreate(command({ tenure: '000' }));
  assert.equal(blank.command.tenure, '');
  assert.equal(blank.plan.terms.tenureMonths, null);
  assert.equal(zero.command.tenure, '0');
  assert.equal(zero.plan.terms.tenureMonths, 0);
  assert.notEqual(blank.canonicalPayload, zero.canonicalPayload);
  assert.deepEqual(blank.plan.baseline.openingAmount, zero.plan.baseline.openingAmount);
});

test('Fixed supported currencies preserve their exact minor units and never convert', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const snapshot = captureNewBasicInvestmentCreate(command({ currency, amount: '9999999.99' }));
    assert.deepEqual(snapshot.plan.baseline.openingAmount, money(999999999, currency));
    assert.equal(snapshot.plan.account.currency, currency);
    assert.deepEqual(snapshot.plan.opening?.entries[0].money, money(999999999, currency));
    assert.deepEqual(decodeBasicInvestmentCreateSnapshot(7, snapshot.json), snapshot);
  }
});

test('Confirmation is recomputed from terms, model and effective date', () => {
  const input = base();
  for (const patch of [{ name: 'Changed' }, { currency: 'USD' }, { amount: '1' }, { tenure: '0' },
    { startDate: '2025-12-10' }, { effectiveDate: '2026-12-10' }, { model: 'market-value' },
    { confirmation: null }, { confirmation: { ...input.confirmation, confirmationKey: '' } }]) {
    assert.throws(() => captureNewBasicInvestmentCreate({ ...input, ...patch }));
    assert.throws(() => captureBasicInvestmentCreateSnapshot({ ...input, ...patch }));
  }
});

test('Exact replay rejects another valid confirmed command or any changed identity', () => {
  const snapshot = saved();
  for (const input of [command({ amount: '100000.26' }), command({ tenure: '0' }), command({ startDate: '2025-12-10' }),
    command({}, '2026-12-10'), { ...base(), accountId: 'other' }, { ...base(), operationKey: 'create:other' },
    { ...base(), opening: { ...opening, eventId: 'other' } }, { ...base(), opening: { ...opening, entryId: 'other' } },
    { ...base(), opening: { ...opening, operationKey: 'opening:other' } },
    { ...base(), opening: { ...opening, recordedAt: '2026-12-09T09:00:00.000Z' } }]) {
    assert.throws(() => verifyBasicInvestmentCreateReplay(7, snapshot.canonicalPayload, snapshot.json, input));
  }
});

test('Snapshot rejects wrong versions, noncanonical bytes and independently altered evidence', () => {
  const snapshot = saved();
  for (const version of [3, 4, 5, 6, 8, '7', null]) assert.throws(() => decodeBasicInvestmentCreateSnapshot(version, snapshot.json));
  for (const json of [snapshot.json + '\n', JSON.stringify(snapshot.command, null, 2), '{',
    JSON.stringify({ ...snapshot.command, tenure: '036' }), JSON.stringify({ ...snapshot.command, extra: true }),
    snapshot.json.replace('"kind":"investment"', '"kind":"investment","kind":"investment"')]) {
    assert.throws(() => decodeBasicInvestmentCreateSnapshot(7, json));
  }
  for (const patch of [{ openingMinorUnits: 1 }, { requiresOpeningEvent: false }]) {
    const payload = JSON.parse(snapshot.canonicalPayload);
    Object.assign(payload.baseline, patch);
    assert.throws(() => verifyBasicInvestmentCreateEvidence(7, JSON.stringify(payload), snapshot.json));
  }
  assert.throws(() => verifyBasicInvestmentCreateEvidence(7, snapshot.canonicalPayload + ' ', snapshot.json));
});

test('Invalid identities, timestamps, foreign payloads and supplied financial facts fail closed', () => {
  for (const patch of [{ accountId: '' }, { accountId: ' bad' }, { operationKey: '' },
    { opening: { ...opening, operationKey: 'create:investment' } }, { opening: { ...opening, eventId: '' } },
    { opening: { ...opening, entryId: ' bad' } }, { opening: { ...opening, recordedAt: '2026-12-09' } },
    { opening: { ...opening, recordedAt: '2026-12-09T24:00:00.000Z' } }, { opening: { ...opening, effectiveDate } },
    { kind: 'loan' }, { payloadVersion: 6 }, { model: 'market-value' }, { balance: money(1) },
    { marketValue: '1' }, { fundingAccountId: 'bank' }, { openingAmount: '1' }, { maturityDate: '2028-12-09' }]) {
    assert.throws(() => captureNewBasicInvestmentCreate({ ...base(), ...patch }));
    assert.throws(() => captureBasicInvestmentCreateSnapshot({ ...base(), ...patch }));
  }
});

test('Malformed money, date and tenure never create a candidate with an earlier confirmation', () => {
  for (const patch of [{ amount: '' }, { amount: '-1' }, { amount: '1.001' }, { amount: '1e2' },
    { currency: 'JPY' }, { tenure: '1000' }, { tenure: '-1' }, { tenure: '1.5' }, { startDate: '2027-02-29' },
    { effectiveDate: '2025-12-08' }, { effectiveDate: '2026-12-09T00:00:00Z' }]) {
    assert.throws(() => captureNewBasicInvestmentCreate({ ...base(), ...patch }));
    assert.throws(() => captureBasicInvestmentCreateSnapshot({ ...base(), ...patch }));
  }
});

test('Structural retained evidence bypasses current product caps only, not fixed v1 semantics or technical limits', () => {
  const rawTerms = { ...terms, name: 'x'.repeat(31), amount: '10000000.00' };
  const retainedTerms = captureRetainedInvestmentEnteredTerms(rawTerms);
  const confirmationKey = JSON.stringify({ contract: BASIC_INVESTMENT_OPENING_ATTESTATION,
    model: BASIC_INVESTMENT_OPENING_MODEL, terms: retainedTerms, effectiveDate });
  const input = { ...base(), ...rawTerms,
    confirmation: { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey } };
  assert.throws(() => captureNewBasicInvestmentCreate(input));
  const snapshot = captureBasicInvestmentCreateSnapshot(input);
  assert.deepEqual(snapshot.plan.baseline.openingAmount, money(1000000000));
  assert.deepEqual(decodeBasicInvestmentCreateSnapshot(7, snapshot.json), snapshot);
  assert.deepEqual(verifyBasicInvestmentCreateReplay(7, snapshot.canonicalPayload, snapshot.json, input), snapshot);
  assert.throws(() => captureNewBasicInvestmentCreate(snapshot.command));
  for (const patch of [{ amount: '90071992547409.92' }, { amount: '-0' }, { tenure: '1000' }, { currency: 'JPY' }]) {
    assert.throws(() => captureRetainedInvestmentEnteredTerms({ ...rawTerms, ...patch }));
  }
});

test('Captured command, original terms, evidence and plan are immutable and detached from caller mutation', () => {
  const input = { ...base(), opening: { ...opening } };
  const snapshot = captureNewBasicInvestmentCreate(input);
  input.amount = '1';
  input.opening.eventId = 'changed';
  input.confirmation.confirmationKey = 'changed';
  assert.deepEqual(snapshot, saved());
  for (const value of [snapshot, snapshot.command, snapshot.command.opening, snapshot.command.confirmation,
    snapshot.plan, snapshot.plan.account, snapshot.plan.terms, snapshot.plan.terms.amount, snapshot.plan.baseline,
    snapshot.plan.opening, snapshot.plan.opening?.header, snapshot.plan.opening?.entries, snapshot.plan.opening?.entries[0]]) {
    assert.ok(value && Object.isFrozen(value));
  }
});
