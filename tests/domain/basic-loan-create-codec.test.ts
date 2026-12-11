import assert from 'node:assert/strict';
import test from 'node:test';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening } from '../../src/domain/accounts/loan/basic-opening';
import { BASIC_LOAN_CREATE_PAYLOAD_VERSION, captureNewBasicLoanCreate, captureBasicLoanCreateSnapshot,
  decodeBasicLoanCreateSnapshot, verifyBasicLoanCreateEvidence, verifyBasicLoanCreateReplay } from '../../src/domain/accounts/loan/create-codec';
import { captureRetainedLoanEnteredTerms } from '../../src/domain/accounts/loan/entered-terms';
import { projectBasicLoanStatement } from '../../src/domain/accounts/loan/basic-loan-statement';

const money = (minorUnits: number, currency = 'INR') => ({ currency, minorUnits });
const terms = { name: 'Synthetic Loan', currency: 'INR', principal: '100000', emiAmount: '5000',
  fees: '1000', otherCharges: '500', interestRate: '12', startDate: '2025-12-10', firstEmiDate: '2026-01-10' };
const effectiveDate = '2026-12-10';
const opening = { eventId: 'loan-event', entryId: 'loan-entry', operationKey: 'opening:loan', recordedAt: '2026-12-10T08:00:00.000Z' };
function command(patch: Partial<typeof terms> = {}, date = effectiveDate, event: typeof opening | null = opening) {
  const entered = { ...terms, ...patch };
  const preview = prepareBasicLoanOpening({ model: BASIC_LOAN_CALCULATION_MODEL, terms: entered, asOf: date });
  assert.equal(preview.status, 'confirmation-required');
  return { kind: 'loan', payloadVersion: BASIC_LOAN_CREATE_PAYLOAD_VERSION, accountId: 'loan', ...entered,
    model: BASIC_LOAN_CALCULATION_MODEL, effectiveDate: date, confirmation: {
      attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey,
    }, operationKey: 'create:loan', opening: event };
}
const base = () => command();
const saved = () => captureNewBasicLoanCreate(base());

test('Historical Loan receipt derives a single signed opening from attested original terms', () => {
  const snapshot = saved(), { account, baseline, opening: event } = snapshot.plan;
  assert.equal(snapshot.payloadVersion, 6);
  assert.deepEqual(account, { id: 'loan', name: terms.name, type: 'loan', currency: 'INR', status: 'active' });
  assert.deepEqual(baseline.openingAmount, money(-4926999));
  assert.deepEqual(baseline.statement.scheduledPrincipalThroughDate, money(5073001));
  assert.deepEqual(baseline.statement.scheduledInterestThroughDate, money(926999));
  assert.deepEqual(event, { header: { id: opening.eventId, kind: 'opening', effectiveDate,
    operationKey: opening.operationKey, recordedAt: opening.recordedAt }, entries: [
    { id: opening.entryId, eventId: opening.eventId, accountId: account.id, money: money(-4926999) },
  ] });
  assert.equal(snapshot.command.principal, '100000.00');
  assert.equal(snapshot.command.emiAmount, '5000.00');
  assert.equal(snapshot.command.fees, '1000.00');
  assert.equal(snapshot.command.otherCharges, '500.00');
  assert.equal(Object.hasOwn(snapshot.command, 'openingAmount'), false);
  assert.equal(Object.hasOwn(snapshot.plan, 'events'), false);
});

test('Confirmed origination before first due uses original principal and setup date, not a disbursement', () => {
  const snapshot = captureNewBasicLoanCreate(command({}, terms.startDate));
  assert.deepEqual(snapshot.plan.baseline.openingAmount, money(-10000000));
  assert.equal(snapshot.plan.baseline.statement.installmentsThroughDate.length, 0);
  assert.equal(snapshot.plan.opening?.header.kind, 'opening');
  assert.equal(snapshot.plan.opening?.header.effectiveDate, terms.startDate);
});

test('Confirmed zero remaining principal needs no opening event and never implies lender closure', () => {
  const snapshot = captureNewBasicLoanCreate(command({}, '2027-11-10', null));
  assert.equal(snapshot.plan.opening, null);
  assert.deepEqual(snapshot.plan.baseline.openingAmount, money(0));
  assert.equal(snapshot.plan.account.status, 'active');
  assert.throws(() => captureNewBasicLoanCreate(command({}, '2027-11-10')));
  assert.throws(() => captureNewBasicLoanCreate(command({}, effectiveDate, null)));
  assert.deepEqual(decodeBasicLoanCreateSnapshot(6, snapshot.json), snapshot);
});

test('Canonical command, independent evidence and exact retained replay round-trip identically', () => {
  const snapshot = saved();
  assert.equal(snapshot.json, JSON.stringify(snapshot.command));
  assert.deepEqual(captureBasicLoanCreateSnapshot(snapshot.command), snapshot);
  assert.deepEqual(decodeBasicLoanCreateSnapshot(6, snapshot.json), snapshot);
  assert.deepEqual(verifyBasicLoanCreateEvidence(6, snapshot.canonicalPayload, snapshot.json), snapshot);
  assert.deepEqual(verifyBasicLoanCreateReplay(6, snapshot.canonicalPayload, snapshot.json, base()), snapshot);
  const payload = JSON.parse(snapshot.canonicalPayload);
  assert.deepEqual(payload.baseline, { installments: 12, principalMinorUnits: 5073001,
    interestMinorUnits: 926999, paymentMinorUnits: 6000000, openingMinorUnits: -4926999 });
});

test('Equivalent normalized money and name text are canonical but rate text retains its precision', () => {
  const snapshot = saved();
  assert.deepEqual(captureNewBasicLoanCreate(command({ name: ' Synthetic Loan ', principal: '100000.00',
    emiAmount: '5000.0', fees: '1000.00', otherCharges: '500.0' })), snapshot);
  const rate = captureNewBasicLoanCreate(command({ interestRate: '12.00' }));
  assert.equal(rate.command.interestRate, '12.00');
  assert.deepEqual(rate.plan.baseline.openingAmount, snapshot.plan.baseline.openingAmount);
  assert.notEqual(rate.json, snapshot.json);
});

test('Blank and explicit zero charges stay distinct and currency is not converted', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const snapshot = captureNewBasicLoanCreate(command({ currency, fees: '', otherCharges: '0' }));
    assert.equal(snapshot.command.fees, '');
    assert.equal(snapshot.command.otherCharges, '0.00');
    assert.equal(snapshot.plan.terms.fees, null);
    assert.deepEqual(snapshot.plan.terms.otherCharges, money(0, currency));
    assert.deepEqual(snapshot.plan.baseline.openingAmount, money(-4926999, currency));
    assert.deepEqual(decodeBasicLoanCreateSnapshot(6, snapshot.json), snapshot);
  }
});

test('Attestation is recomputed from exact terms and effective date, never treated as authorization', () => {
  const input = base();
  for (const patch of [{ principal: '110000' }, { interestRate: '12.0' }, { fees: '' },
    { otherCharges: '0' }, { currency: 'USD' }, { name: 'Changed' }, { effectiveDate: '2026-12-11' },
    { confirmation: null }, { confirmation: { ...input.confirmation, confirmationKey: '' } }]) {
    assert.throws(() => captureNewBasicLoanCreate({ ...input, ...patch }));
    assert.throws(() => captureBasicLoanCreateSnapshot({ ...input, ...patch }));
  }
});

test('Exact replay rejects another valid confirmed command or changed identity', () => {
  const snapshot = saved();
  for (const input of [command({ fees: '1001' }), command({ interestRate: '12.0' }),
    command({}, '2026-12-11'), { ...base(), accountId: 'other' },
    { ...base(), operationKey: 'create:other' },
    { ...base(), opening: { ...opening, eventId: 'other' } },
    { ...base(), opening: { ...opening, entryId: 'other' } },
    { ...base(), opening: { ...opening, operationKey: 'opening:other' } },
    { ...base(), opening: { ...opening, recordedAt: '2026-12-10T09:00:00.000Z' } }]) {
    assert.throws(() => verifyBasicLoanCreateReplay(6, snapshot.canonicalPayload, snapshot.json, input));
  }
});

test('Retained receipt rejects wrong versions, noncanonical bytes and independently altered evidence', () => {
  const snapshot = saved();
  for (const version of [3, 4, 5, 7, '6', null]) assert.throws(() => decodeBasicLoanCreateSnapshot(version, snapshot.json));
  for (const json of [snapshot.json + '\n', JSON.stringify(snapshot.command, null, 2), '{',
    JSON.stringify({ ...snapshot.command, principal: '100000' }),
    JSON.stringify({ ...snapshot.command, extra: true })]) assert.throws(() => decodeBasicLoanCreateSnapshot(6, json));
  const payload = JSON.parse(snapshot.canonicalPayload);
  payload.baseline.openingMinorUnits++;
  assert.throws(() => verifyBasicLoanCreateEvidence(6, JSON.stringify(payload), snapshot.json));
  assert.throws(() => verifyBasicLoanCreateEvidence(6, snapshot.canonicalPayload + ' ', snapshot.json));
});

test('Invalid identities, timestamps, unsupported fields and foreign payloads fail closed', () => {
  for (const patch of [{ accountId: '' }, { accountId: ' bad' }, { operationKey: '' },
    { opening: { ...opening, operationKey: 'create:loan' } },
    { opening: { ...opening, eventId: '' } }, { opening: { ...opening, entryId: ' bad' } },
    { opening: { ...opening, recordedAt: '2026-12-10' } }, { opening: { ...opening, effectiveDate } },
    { kind: 'wallet' }, { payloadVersion: 5 }, { model: 'flat' }, { outstanding: 1 }, { balance: money(-1) },
    { paidThrough: effectiveDate }, { feesPaid: money(1) }, { openingAmount: '-1' }]) {
    assert.throws(() => captureNewBasicLoanCreate({ ...base(), ...patch }));
  }
});

test('Incomplete or unsupported terms cannot create a receipt even with an earlier attestation', () => {
  for (const patch of [{ principal: '0' }, { emiAmount: '' }, { interestRate: '' }, { emiAmount: '1000' },
    { firstEmiDate: '2026-01-11' }, { effectiveDate: '2025-12-09' }, { otherCharges: '-1' }]) {
    assert.throws(() => captureBasicLoanCreateSnapshot({ ...base(), ...patch }));
  }
});

test('Retained structural reconstruction is independent of current new-input caps, not a new admission bypass', () => {
  // Synthetic structural fixture outside current new-write envelope. Build
  // the exact attestation shape independently; never synthesize this in UI.
  const rawTerms = { ...terms, name: 'x'.repeat(31), principal: '10000000.00', emiAmount: '10000000.00', interestRate: '0' };
  const retainedTerms = captureRetainedLoanEnteredTerms(rawTerms);
  const statement = projectBasicLoanStatement({ scheduleInput: { model: BASIC_LOAN_CALCULATION_MODEL,
    principal: retainedTerms.principal, emiAmount: retainedTerms.emiAmount, annualRateText: retainedTerms.interestRateText,
    startDate: retainedTerms.startDate, firstEmiDate: retainedTerms.firstEmiDate }, asOf: terms.startDate });
  assert.equal(statement.status, 'projected');
  const confirmationKey = JSON.stringify({ contract: BASIC_LOAN_OPENING_ATTESTATION, model: statement.model,
    terms: retainedTerms, asOf: statement.asOf, installmentCount: statement.installmentsThroughDate.length,
    principal: statement.scheduledPrincipalThroughDate, interest: statement.scheduledInterestThroughDate,
    payment: statement.scheduledPaymentThroughDate, remaining: statement.projectedRemainingPrincipal });
  const input = { ...base(), ...rawTerms, effectiveDate: terms.startDate,
    confirmation: { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey } };
  assert.throws(() => captureNewBasicLoanCreate(input));
  const snapshot = captureBasicLoanCreateSnapshot(input);
  assert.deepEqual(snapshot.plan.baseline.openingAmount, money(-1000000000));
  assert.deepEqual(decodeBasicLoanCreateSnapshot(6, snapshot.json), snapshot);
  assert.throws(() => captureNewBasicLoanCreate(snapshot.command));
});

test('Captured command and plan are immutable and detached from subsequent caller mutation', () => {
  const input = { ...base(), opening: { ...opening } };
  const snapshot = captureNewBasicLoanCreate(input);
  input.principal = '1'; input.opening.eventId = 'changed';
  assert.deepEqual(snapshot, saved());
  for (const value of [snapshot, snapshot.command, snapshot.command.opening, snapshot.command.confirmation,
    snapshot.plan, snapshot.plan.account, snapshot.plan.terms, snapshot.plan.baseline, snapshot.plan.opening,
    snapshot.plan.opening?.header, snapshot.plan.opening?.entries, snapshot.plan.opening?.entries[0]]) {
    assert.ok(value && Object.isFrozen(value));
  }
});
