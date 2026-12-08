import assert from 'node:assert/strict';
import test from 'node:test';
import { ACCOUNT_CLASSIFICATIONS, accountClassification, isAccountType } from '../../src/domain/accounts/account-type';
import { createAccount, validateAccount } from '../../src/domain/accounts/account';
import { ACCOUNT_NAME_MAX_LENGTH, isAccountNameDraft, normalizeNewAccountName, normalizeAccountName, validateAccountId } from '../../src/domain/accounts/account-validation';
import { proposeAccountArchive, renameAccount, requireActiveAccount } from '../../src/domain/accounts/account-lifecycle';
import { createMoney } from '../../src/domain/money/money';

const input = { id: 'account-01', name: 'Cash', type: 'cash', currency: 'INR' } as const;
const cash = () => createAccount(input);
const snapshot = (minorUnits = 0, currency = 'INR', accountId = input.id as string) => ({
  accountId, balance: createMoney(currency, minorUnits),
});

test('six fixed account types have one immutable classification, including borrowed loan', () => {
  assert.deepEqual(ACCOUNT_CLASSIFICATIONS, {
    cash: 'asset', bank: 'asset', wallet: 'asset', 'credit-card': 'liability', loan: 'liability', investment: 'asset',
  });
  assert.ok(Object.isFrozen(ACCOUNT_CLASSIFICATIONS));
  for (const [type, classification] of Object.entries(ACCOUNT_CLASSIFICATIONS)) {
    assert.equal(isAccountType(type), true);
    assert.equal(accountClassification(type), classification);
    assert.equal(createAccount({ ...input, type }).type, type);
  }
  for (const type of ['Cash', 'custom', 'constructor', '__proto__', null, ['cash']]) {
    assert.equal(isAccountType(type), false);
    assert.throws(() => accountClassification(type), TypeError);
    assert.throws(() => createAccount({ ...input, type }), TypeError);
  }
});

test('creation returns frozen active model with only common identity fields', () => {
  const account = createAccount({ ...input, name: '  Personal Cash  ' });
  assert.deepEqual(account, { ...input, name: 'Personal Cash', status: 'active' });
  assert.ok(Object.isFrozen(account));
  assert.equal(Reflect.set(account, 'currency', 'USD'), false);
  assert.equal(Reflect.set(account, 'type', 'bank'), false);
  assert.equal(Reflect.set(account, 'id', 'changed'), false);
  assert.equal(Object.hasOwn(account, 'currentBalance'), false);
  assert.equal(Object.hasOwn(account, 'classification'), false);
});

test('all posting currencies supported by money registry are valid, other codes fail closed', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    assert.equal(createAccount({ ...input, currency }).currency, currency);
  }
  for (const currency of ['JPY', 'inr', ' INR', '__proto__', 1, null]) {
    assert.throws(() => createAccount({ ...input, currency }), TypeError);
  }
});

test('opaque account identity is preserved exactly and never generated or coerced', () => {
  for (const id of ['account-01', 'Account-01', 'synthetic:001']) {
    assert.equal(validateAccountId(id), id);
    assert.equal(createAccount({ ...input, id }).id, id);
  }
  for (const id of ['', ' ', ' account-01', 'account-01 ', 'x\n', 'x\u0000', 1, null]) {
    assert.throws(() => createAccount({ ...input, id }), TypeError);
  }
});

test('name normalization preserves Unicode and internal spacing without inventing business limits', () => {
  assert.equal(normalizeAccountName('  घर  खर्च  '), 'घर  खर्च');
  assert.equal(normalizeAccountName('  Caf\u00e9  '), 'Caf\u00e9');
  assert.equal(normalizeAccountName('x'.repeat(300)), 'x'.repeat(300));
  assert.equal(createAccount({ ...input, id: 'second' }).name, cash().name);
  for (const name of ['', '  ', '\nCash', 'Cash\tBox', 'a\u0000b', 1, null]) {
    assert.throws(() => createAccount({ ...input, name }), TypeError);
  }
});

test('creation rejects malformed, inherited, unexpected and lifecycle fields', () => {
  for (const value of [null, [], {}, Object.create(input), { ...input, currentBalance: 0 },
    { ...input, classification: 'asset' }, { ...input, status: 'archived' }, { ...input, groupId: 'custom' },
    { ...input, [Symbol('extra')]: true }]) {
    assert.throws(() => createAccount(value), TypeError);
  }
});

test('canonical record validation admits both states without silent normalization or extra data', () => {
  const active = cash();
  const archived = { ...active, status: 'archived' } as const;
  assert.deepEqual(validateAccount(active), active);
  assert.deepEqual(validateAccount(archived), archived);
  assert.ok(Object.isFrozen(validateAccount(archived)));
  for (const value of [input, { ...active, name: ' Cash ' }, { ...active, status: 'deleted' },
    { ...active, currency: 'JPY' }, { ...active, type: 'custom' }, { ...active, currentBalance: 0 }]) {
    assert.throws(() => validateAccount(value), TypeError);
  }
});

test('rename creates frozen replacement preserving identity, type, currency and active state', () => {
  const before = cash();
  const renamed = renameAccount(before, '  Daily cash  ');
  assert.deepEqual(renamed, { ...before, name: 'Daily cash' });
  assert.ok(Object.isFrozen(renamed));
  assert.equal(before.name, 'Cash');
  assert.throws(() => renameAccount(before, ' '), TypeError);
});

test('archive candidate requires a matching validated zero balance and preserves identity', () => {
  const before = cash();
  const archived = proposeAccountArchive(before, snapshot());
  assert.deepEqual(archived, { ...before, status: 'archived' });
  assert.equal(before.status, 'active');
  assert.ok(Object.isFrozen(archived));
  assert.deepEqual(validateAccount(archived), archived);
});

test('archive rejects nonzero balances, account or currency mismatch, and invalid evidence', () => {
  for (const amount of [1, -1, Number.MAX_SAFE_INTEGER]) {
    assert.throws(() => proposeAccountArchive(cash(), snapshot(amount)), /Nonzero balance/);
  }
  assert.throws(() => proposeAccountArchive(cash(), snapshot(0, 'USD')), /currency mismatch/);
  assert.throws(() => proposeAccountArchive(cash(), snapshot(0, 'INR', 'another')), /account mismatch/);
  for (const evidence of [null, {}, Object.create(snapshot()), { ...snapshot(), extra: true },
    { accountId: input.id, balance: { currency: 'INR', minorUnits: NaN } },
    { accountId: input.id, balance: { currency: 'INR', minorUnits: 0.1 } }]) {
    assert.throws(() => proposeAccountArchive(cash(), evidence));
  }
});

test('archived records remain readable but ordinary active-state operations fail closed', () => {
  const before = cash();
  const archived = proposeAccountArchive(before, snapshot());
  assert.deepEqual(requireActiveAccount(before), before);
  assert.deepEqual(validateAccount(archived), archived);
  assert.throws(() => requireActiveAccount(archived), /archived/);
  assert.throws(() => renameAccount(archived, 'New name'), /archived/);
  assert.throws(() => proposeAccountArchive(archived, snapshot()), /archived/);
});

test('new account display name limit preserves legacy record decoding and rejects 31 characters', () => {
  const max = 'x'.repeat(30);
  const long = 'x'.repeat(31);
  assert.equal(ACCOUNT_NAME_MAX_LENGTH, 30);
  assert.equal(normalizeNewAccountName(max), max);
  assert.equal(normalizeNewAccountName('  Cash  '), 'Cash');
  assert.equal(isAccountNameDraft(''), true);
  assert.equal(isAccountNameDraft('😀'.repeat(15)), true);
  assert.equal(isAccountNameDraft('😀'.repeat(15) + 'x'), false);
  for (const value of [long, max + ' ', ' ', '', 'a\n', null]) assert.throws(() => normalizeNewAccountName(value), TypeError);
  const legacy = { ...cash(), name: long };
  assert.deepEqual(validateAccount(legacy), legacy);
  assert.throws(() => renameAccount(legacy, long), TypeError);
  assert.equal(renameAccount(legacy, max).name, max);
  assert.equal(proposeAccountArchive(legacy, snapshot()).name, long);
});
