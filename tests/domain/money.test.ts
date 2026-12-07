import assert from 'node:assert/strict';
import test from 'node:test';
import { POSTING_CURRENCIES, isPostingCurrency, postingPrecision } from '../../src/domain/money/currency';
import { createMoney, validateMoney, type Money } from '../../src/domain/money/money';
import { parseMoney } from '../../src/domain/money/parser';
import { addMoney, subtractMoney, sumMoney } from '../../src/domain/money/arithmetic';

const max = Number.MAX_SAFE_INTEGER;
const inr = (minorUnits: number) => createMoney('INR', minorUnits);

test('posting registry contains exactly the four approved currencies and is immutable', () => {
  assert.deepEqual(POSTING_CURRENCIES, { INR: 2, USD: 2, EUR: 2, GBP: 2 });
  assert.ok(Object.isFrozen(POSTING_CURRENCIES));
  for (const code of Object.keys(POSTING_CURRENCIES)) {
    assert.equal(isPostingCurrency(code), true);
    assert.equal(postingPrecision(code), 2);
  }
  for (const value of ['JPY', 'inr', ' INR', '__proto__', 'constructor', null, ['INR']]) {
    assert.equal(isPostingCurrency(value), false);
    assert.throws(() => postingPrecision(value), TypeError);
  }
});

test('validated money is immutable, normalizes zero and admits both safe bounds', () => {
  assert.ok(Object.isFrozen(inr(1)));
  assert.equal(Object.is(inr(-0).minorUnits, -0), false);
  assert.equal(inr(max).minorUnits, max);
  assert.equal(inr(-max).minorUnits, -max);
});

test('invalid numeric and currency values fail closed', () => {
  for (const value of [NaN, Infinity, -Infinity, 0.1, max + 1, -max - 1, '100', null, 1n]) {
    assert.throws(() => createMoney('INR', value), RangeError);
  }
  assert.throws(() => createMoney('JPY', 1), TypeError);
  for (const value of [null, [], {}, { currency: 'INR' }, Object.create({ currency: 'INR', minorUnits: 1 })]) {
    assert.throws(() => validateMoney(value), TypeError);
  }
});

test('decimal parsing is exact for every supported currency', () => {
  for (const code of Object.keys(POSTING_CURRENCIES)) {
    for (const [text, minor] of [['1250.75', 125075], ['0.10', 10], ['1', 100], ['1.2', 120], ['0001.01', 101], ['0', 0]] as const) {
      assert.deepEqual(parseMoney(code, text), { currency: code, minorUnits: minor });
    }
  }
  assert.deepEqual(addMoney(parseMoney('INR', '0.10'), parseMoney('INR', '0.20')), inr(30));
});

test('decimal parser rejects malformed, ambiguous and non-text input', () => {
  for (const text of ['', ' ', ' 1', '1 ', '1\n', '1\r\n', '.1', '1.', '1e3', '+1', '1,000', '1,2', 'NaN', 'Infinity', '१', '１', '1_0', 1, null]) {
    assert.throws(() => parseMoney('INR', text), TypeError);
  }
  assert.throws(() => parseMoney('INR', '1.001'), RangeError);
  assert.throws(() => parseMoney('JPY', '1'), TypeError);
});

test('negative text requires explicit signed context and negative zero is normalized', () => {
  for (const text of ['-1', '-0', '-0.00']) assert.throws(() => parseMoney('INR', text), TypeError);
  assert.deepEqual(parseMoney('INR', '-1.25', true), inr(-125));
  assert.equal(Object.is(parseMoney('INR', '-0.00', true).minorUnits, -0), false);
});

test('parser admits exact safe boundary and rejects one minor unit beyond it', () => {
  assert.deepEqual(parseMoney('INR', '90071992547409.91'), inr(max));
  assert.deepEqual(parseMoney('INR', '-90071992547409.91', true), inr(-max));
  assert.throws(() => parseMoney('INR', '90071992547409.92'), RangeError);
  assert.throws(() => parseMoney('INR', '-90071992547409.92', true), RangeError);
  assert.throws(() => parseMoney('INR', '9'.repeat(1000)), RangeError);
});

test('addition, subtraction and empty sum preserve currency and exact signs', () => {
  assert.deepEqual(addMoney(inr(100), inr(-20)), inr(80));
  assert.deepEqual(subtractMoney(inr(20), inr(100)), inr(-80));
  assert.deepEqual(subtractMoney(inr(-20), inr(-100)), inr(80));
  assert.deepEqual(sumMoney('GBP', []), createMoney('GBP', 0));
  assert.throws(() => sumMoney('JPY', []), TypeError);
});

test('all arithmetic rejects mixed currencies and invalid operands', () => {
  const usd = createMoney('USD', 1);
  assert.throws(() => addMoney(inr(1), usd), TypeError);
  assert.throws(() => subtractMoney(inr(1), usd), TypeError);
  assert.throws(() => sumMoney('INR', [usd]), TypeError);
  const invalid = { currency: 'INR', minorUnits: NaN } as Money;
  assert.throws(() => addMoney(invalid, inr(1)), RangeError);
  assert.throws(() => subtractMoney(inr(1), invalid), RangeError);
  assert.throws(() => sumMoney('INR', [invalid]), RangeError);
});

test('addition and subtraction reject positive and negative overflow', () => {
  assert.throws(() => addMoney(inr(max), inr(1)), RangeError);
  assert.throws(() => addMoney(inr(-max), inr(-1)), RangeError);
  assert.throws(() => subtractMoney(inr(max), inr(-1)), RangeError);
  assert.throws(() => subtractMoney(inr(-max), inr(1)), RangeError);
  assert.deepEqual(subtractMoney(inr(max), inr(max)), inr(0));
});

test('exact cumulative sum is order independent even when a prefix exceeds safe range', () => {
  for (const values of [[max, max, -max], [max, -max, max], [-max, max, max]]) {
    assert.deepEqual(sumMoney('INR', values.map(inr)), inr(max));
  }
  for (const values of [[max, 1], [1, max], [-max, -1]]) {
    assert.throws(() => sumMoney('INR', values.map(inr)), RangeError);
  }
});
