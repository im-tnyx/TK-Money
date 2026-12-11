import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount } from '../../src/domain/accounts/account';
import { createMoney } from '../../src/domain/money/money';
import { EVENT_KINDS, isEventKind } from '../../src/domain/ledger/event-type';
import { validateEffectiveDate, validateRecordedAt } from '../../src/domain/ledger/financial-date';
import { validateOperationKey } from '../../src/domain/ledger/operation-key';
import { validateEventHeader } from '../../src/domain/ledger/event';
import { validateLedgerEntry } from '../../src/domain/ledger/entry';
import { validateLedgerEvent } from '../../src/domain/ledger/ledger-validation';

const a = createAccount({ id: 'a', name: 'Cash', type: 'cash', currency: 'INR' });
const b = createAccount({ id: 'b', name: 'Bank', type: 'bank', currency: 'INR' });
const usd = createAccount({ id: 'usd', name: 'USD', type: 'wallet', currency: 'USD' });
const header = (kind = 'income') => ({ id: 'event-1', kind, effectiveDate: '2024-02-29',
  recordedAt: '2024-03-01T00:00:00.123Z', operationKey: 'operation-1' });
const entry = (minorUnits = 100, accountId = 'a', id = 'entry-1', currency = 'INR') => ({
  id, eventId: 'event-1', accountId, money: createMoney(currency, minorUnits),
});

test('strict Gregorian dates include leap centuries but reject impossible and noncanonical dates', () => {
  for (const value of ['0001-01-01', '2000-02-29', '2024-02-29', '9999-12-31']) assert.equal(validateEffectiveDate(value), value);
  for (const value of ['0000-01-01', '1900-02-29', '2100-02-29', '2023-02-29', '2024-04-31', '2024-00-01',
    '2024-13-01', '2024-01-00', '2024-2-01', '2024-01-01\n', '２０２４-01-01', null]) assert.throws(() => validateEffectiveDate(value));
});

test('recorded time requires a valid canonical UTC timestamp with milliseconds', () => {
  const value = '2024-02-29T23:59:59.999Z';
  assert.equal(validateRecordedAt(value), value);
  for (const bad of ['2023-02-29T00:00:00.000Z', '2024-02-29T24:00:00.000Z', '2024-02-29T00:60:00.000Z',
    '2024-02-29T00:00:60.000Z', '2024-02-29T00:00:00Z', '2024-02-29T00:00:00.000+00:00',
    '2024-02-29T00:00:00.000z', '2024-02-29T00:00:00.000Z\n', 0]) assert.throws(() => validateRecordedAt(bad));
});

test('operation keys are opaque, exact and caller supplied', () => {
  for (const value of ['Operation-1', 'operation-1', 'scope:001']) assert.equal(validateOperationKey(value), value);
  for (const value of ['', ' ', ' key', 'key ', 'key\n', 'key\u0000', 1, null]) assert.throws(() => validateOperationKey(value));
});

test('supported event discriminants exclude unapproved adjustment', () => {
  assert.deepEqual(EVENT_KINDS, ['opening', 'income', 'expense', 'transfer', 'reversal']);
  assert.ok(Object.isFrozen(EVENT_KINDS));
  for (const kind of EVENT_KINDS) assert.equal(isEventKind(kind), true);
  for (const kind of ['adjustment', 'Income', '__proto__', null]) {
    assert.equal(isEventKind(kind), false);
    assert.throws(() => validateEventHeader({ ...header(), kind }));
  }
});

test('header is frozen and keeps effective date separate from recorded time', () => {
  const input = header();
  const result = validateEventHeader(input);
  assert.deepEqual(result, input);
  assert.ok(Object.isFrozen(result));
  input.id = 'changed';
  assert.equal(result.id, 'event-1');
  assert.equal(result.effectiveDate, '2024-02-29');
});

test('header rejects invalid identity, date, key and extra or inherited fields', () => {
  for (const input of [null, [], {}, Object.create(header()), { ...header(), id: '' },
    { ...header(), operationKey: ' ' }, { ...header(), effectiveDate: '2024-02-30' },
    { ...header(), recordedAt: '2024-02-29' }, { ...header(), total: 100 },
    { ...header(), originalEventId: 'other' }]) assert.throws(() => validateEventHeader(input));
});

test('reversal header requires an explicit non-self original link, not proof of target validity', () => {
  const reversal = { ...header('reversal'), originalEventId: 'old-event' };
  assert.deepEqual(validateEventHeader(reversal), reversal);
  assert.throws(() => validateEventHeader(header('reversal')));
  assert.throws(() => validateEventHeader({ ...reversal, originalEventId: 'event-1' }));
  assert.throws(() => validateEventHeader({ ...reversal, originalEventId: '' }));
});

test('entry is deeply frozen and validates exact signed money without zero', () => {
  const input = entry(-100);
  const result = validateLedgerEntry(input);
  assert.deepEqual(result, input);
  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.money));
  input.id = 'changed';
  assert.equal(result.id, 'entry-1');
  for (const amount of [0, -0]) assert.throws(() => validateLedgerEntry(entry(amount)));
  assert.equal(validateLedgerEntry(entry(Number.MAX_SAFE_INTEGER)).money.minorUnits, Number.MAX_SAFE_INTEGER);
});

test('entry rejects malformed IDs, unsafe amounts and unexpected fields', () => {
  for (const input of [null, [], Object.create(entry()), { ...entry(), id: ' ' }, { ...entry(), eventId: '' },
    { ...entry(), accountId: ' a' }, { ...entry(), balance: 100 },
    { ...entry(), money: { currency: 'INR', minorUnits: 0.1 } },
    { ...entry(), money: { currency: 'USD', minorUnits: Number.MAX_SAFE_INTEGER + 1 } },
    { ...entry(), money: { currency: 'JPY', minorUnits: 1 } },
    { ...entry(), money: { currency: 'INR', minorUnits: 1, display: '1' } }]) assert.throws(() => validateLedgerEntry(input));
});

test('whole event validates one opening, income or expense and rejects bad direction or count', () => {
  for (const [kind, amount] of [['opening', -100], ['opening', 100], ['income', 100], ['expense', -100]] as const) {
    const result = validateLedgerEvent(header(kind), [entry(amount)], [a]);
    assert.equal(result.entries[0].money.minorUnits, amount);
    assert.ok(Object.isFrozen(result));
    assert.ok(Object.isFrozen(result.entries));
  }
  for (const kind of ['opening', 'income', 'expense']) {
    assert.throws(() => validateLedgerEvent(header(kind), [], [a]));
    assert.throws(() => validateLedgerEvent(header(kind), [entry(), entry(100, 'b', 'entry-2')], [a, b]));
  }
  assert.throws(() => validateLedgerEvent(header(), [entry(-100)], [a]));
  assert.throws(() => validateLedgerEvent(header('expense'), [entry(100)], [a]));
});

test('whole event rejects missing references, currency and event mismatch, duplicates and sparse arrays', () => {
  assert.throws(() => validateLedgerEvent(header(), [entry()], []));
  assert.throws(() => validateLedgerEvent(header(), [entry(1, 'a', 'entry-1', 'USD')], [a]));
  assert.throws(() => validateLedgerEvent(header(), [{ ...entry(), eventId: 'other' }], [a]));
  assert.throws(() => validateLedgerEvent(header(), [entry()], [a, a]));
  assert.throws(() => validateLedgerEvent(header('transfer'), [entry(-100), entry(100, 'b')], [a, b]));
  assert.throws(() => validateLedgerEvent(header(), Array(1), [a]));
  assert.throws(() => validateLedgerEvent(header(), [entry()], Array(1)));
});

test('transfer structure requires two distinct equal-opposite same-currency entries', () => {
  const left = entry(-100), right = entry(100, 'b', 'entry-2');
  assert.equal(validateLedgerEvent(header('transfer'), [left, right], [a, b]).entries.length, 2);
  assert.equal(validateLedgerEvent(header('transfer'), [right, left], [a, b]).entries.length, 2);
  for (const entries of [[left], [left, entry(99, 'b', 'entry-2')], [left, entry(100, 'a', 'entry-2')],
    [left, entry(100, 'usd', 'entry-2', 'USD')], [left, right, entry(1, 'b', 'entry-3')]]) {
    assert.throws(() => validateLedgerEvent(header('transfer'), entries, [a, b, usd]));
  }
});

test('historical archived references and reversal shape do not establish posting eligibility', () => {
  const archived = { ...a, status: 'archived' } as const;
  const result = validateLedgerEvent(header(), [entry()], [archived]);
  assert.equal(result.entries[0].accountId, 'a');
  const reversal = { ...header('reversal'), originalEventId: 'unverified-target' };
  assert.equal(validateLedgerEvent(reversal, [entry(-100)], [archived]).header.kind, 'reversal');
  assert.throws(() => validateLedgerEvent(reversal, [], [a]));
});
