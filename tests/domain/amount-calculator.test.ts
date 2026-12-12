import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyCalculatorDraft, createCalculatorDraft, evaluateAmountExpression, pressCalculatorKey, replaceCalculatorDraft, type CalculatorKey } from '../../src/domain/money/calculator';

const unsigned = { currency: 'INR', allowNegative: false };
const signed = { currency: 'INR', allowNegative: true };
test('Save classification accepts complete literals, treating unary minus only as a sign', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const policy = { currency, allowNegative: true };
    for (const [text, amount] of [['5000', '5000.00'], ['5000.50', '5000.50'], ['-500', '-500.00'], ['0', '0.00'], ['9999999.99', '9999999.99']]) {
      assert.deepEqual(classifyCalculatorDraft(createCalculatorDraft(text, policy), policy), { kind: 'amount', amount });
    }
    assert.deepEqual(classifyCalculatorDraft(createCalculatorDraft('-', policy), policy), { kind: 'invalid' });
  }
});
test('Save classification requires explicit calculation for binary operators and percentages; equals resolves it', () => {
  for (const expression of ['5000+200', '5000-200', '5000+10%', '5000×2', '5000÷2', '10%']) {
    const draft = replaceCalculatorDraft(createCalculatorDraft('100', unsigned), expression, unsigned);
    assert.deepEqual(classifyCalculatorDraft(draft, unsigned), { kind: 'expression' });
    const result = pressCalculatorKey(draft, '=', unsigned);
    assert.equal(result.accepted, undefined);
    assert.equal(classifyCalculatorDraft(result.draft, unsigned).kind, 'amount');
  }
});
test('Save classification rejects incomplete, division-by-zero, precision, overflow and retained rejected text', () => {
  for (const input of ['.', '5000.', '5000+', '-500', '5000÷0', '10÷3', '9999999.99+1', '10000000', '5.001', '1,000']) {
    const draft = replaceCalculatorDraft(createCalculatorDraft('100', unsigned), input, unsigned);
    assert.deepEqual(classifyCalculatorDraft(draft, unsigned), { kind: 'invalid' }, input);
  }
});
test('blank classification preserves form-owned required and optional semantics', () => {
  assert.deepEqual(classifyCalculatorDraft(createCalculatorDraft('', unsigned), unsigned), { kind: 'blank', amount: '' });
  const bad = replaceCalculatorDraft(createCalculatorDraft('', unsigned), 'bad', unsigned);
  assert.deepEqual(classifyCalculatorDraft(bad, unsigned), { kind: 'invalid' });
});
test('exact calculator respects precedence, currency precision and rational intermediates', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const policy = { currency, allowNegative: false };
    for (const [expression, result] of [
      ['250×4', '1000.00'], ['0.1+0.2', '0.30'], ['2+3×4-1', '13.00'],
      ['10÷3×3', '10.00'], ['0.01÷2×2', '0.01'], ['9999999.99', '9999999.99'],
    ]) assert.equal(evaluateAmountExpression(expression, policy), result);
    assert.throws(() => evaluateAmountExpression('10÷3', policy), /precision/);
    assert.throws(() => evaluateAmountExpression('1÷0', policy), /zero/);
    assert.throws(() => evaluateAmountExpression('9999999+1', policy), /limit/);
    assert.throws(() => evaluateAmountExpression('1-2', policy), /Negative/);
    assert.throws(() => evaluateAmountExpression('-0', policy), /Negative/);
  }
  assert.equal(evaluateAmountExpression('-50+20', signed), '-30.00');
  assert.equal(evaluateAmountExpression('50-80', signed), '-30.00');
  assert.equal(evaluateAmountExpression('2*3/2', unsigned), '3.00');
  for (const expression of ['', '.', '2+', '2..0', '1e3', '2++3', '1,000', ' 2', '2×-3', '99999999', '2.001', '1\n', '1'.repeat(129), Array(17).fill('1').join('+')]) {
    assert.throws(() => evaluateAmountExpression(expression, unsigned));
  }
});
test('calculator keys share one display and OK remains an explicit apply action', () => {
  let draft = createCalculatorDraft('', unsigned);
  const press = (key: CalculatorKey) => { const next = pressCalculatorKey(draft, key, unsigned); draft = next.draft; return next; };
  for (const key of ['2', '×', '2'] as const) assert.equal(press(key).accepted, undefined);
  assert.equal(draft.text, '2×2');
  assert.equal(press('=').accepted, undefined);
  assert.equal(draft.text, '4.00');
  assert.equal(press('OK').accepted, '4.00');
  press('3'); press('000'); assert.equal(draft.text, '3000');
  press('⌫'); assert.equal(draft.text, '300');
  press('+'); press('-'); press('1'); assert.equal(draft.text, '300-1');
  assert.equal(press('OK').accepted, '299.00');
  press('Clear'); assert.equal(press('OK').accepted, '');
  press('.'); press('5'); assert.equal(draft.text, '0.5');
  assert.equal(press('OK').accepted, '0.50');
});
test('rejected edits never accept retained values; incomplete, signed and optional drafts stay distinct', () => {
  const original = createCalculatorDraft('123', unsigned);
  for (const text of ['10000000', '123.456', '123,456', '12++3', '-1']) {
    const rejected = replaceCalculatorDraft(original, text, unsigned);
    assert.equal(rejected.text, '123'); assert.equal(rejected.rejected, true);
    assert.equal(pressCalculatorKey(rejected, 'OK', unsigned).accepted, undefined);
    const corrected = replaceCalculatorDraft(rejected, '2', unsigned);
    assert.equal(pressCalculatorKey(corrected, 'OK', unsigned).accepted, '2.00');
  }
  for (const text of ['2+', '.', '2.', '2÷0']) {
    const result = pressCalculatorKey(replaceCalculatorDraft(original, text, unsigned), 'OK', unsigned);
    assert.equal(result.accepted, undefined); assert.ok(result.draft.error);
  }
  const minus = pressCalculatorKey(createCalculatorDraft('', signed), '-', signed).draft;
  assert.equal(minus.text, '-');
  assert.equal(pressCalculatorKey(minus, 'OK', signed).accepted, undefined);
  const negative = pressCalculatorKey(minus, '5', signed).draft;
  assert.equal(pressCalculatorKey(negative, 'OK', signed).accepted, '-5.00');
  const denied = pressCalculatorKey(createCalculatorDraft('', unsigned), '-', unsigned);
  assert.equal(denied.accepted, undefined); assert.equal(denied.draft.text, ''); assert.ok(denied.draft.error);
  assert.equal(pressCalculatorKey(denied.draft, 'OK', unsigned).accepted, undefined);
  assert.equal(pressCalculatorKey(createCalculatorDraft('0', unsigned), 'OK', unsigned).accepted, '0.00');
});


test('percentage is exact, relative after addition/subtraction and a ratio for multiplication/division', () => {
  for (const currency of ['INR', 'USD', 'EUR', 'GBP']) {
    const policy = { currency, allowNegative: false };
    for (const [expression, result] of [
      ['1000×10%', '100.00'], ['1000+10%', '1100.00'], ['1000-10%', '900.00'],
      ['2500×18%', '450.00'], ['2500+18%', '2950.00'], ['1000÷10%', '10000.00'],
      ['1000+12.5%', '1125.00'], ['10%', '0.10'], ['1000+0%', '1000.00'],
      ['1000+10%+10%', '1210.00'], ['1000-10%-10%', '810.00'],
      ['100+10%×2', '120.00'], ['100+2×10%', '100.20'], ['100×2+10%', '220.00'],
      ['0.01×50%×2', '0.01'], ['9999999.99×100%', '9999999.99'],
    ]) assert.equal(evaluateAmountExpression(expression, policy), result);
    assert.throws(() => evaluateAmountExpression('100÷0%', policy), /zero/);
    assert.throws(() => evaluateAmountExpression('0.01×50%', policy), /precision/);
    assert.throws(() => evaluateAmountExpression('9999999+1%', policy), /limit/);
    assert.throws(() => evaluateAmountExpression('100-150%', policy), /Negative/);
  }
  assert.equal(evaluateAmountExpression('100-150%', signed), '-50.00');
  assert.equal(evaluateAmountExpression('-100+10%', signed), '-110.00');
  assert.equal(evaluateAmountExpression('-50%', signed), '-0.50');
  for (const text of ['%', '2+%', '2%%', '2%3', '2.%', '2%+', '2%+%', '2×%', '%2', '2%×', '2.001%', '10000000%', '2%\n']) {
    assert.throws(() => evaluateAmountExpression(text, unsigned));
  }
});

test('percentage key remains in the same draft, validates before OK and supports double/triple zero', () => {
  let draft = createCalculatorDraft('', unsigned);
  const press = (key: CalculatorKey) => { const next = pressCalculatorKey(draft, key, unsigned); draft = next.draft; return next; };
  for (const key of ['1', '000', '+', '1', '0', '%'] as const) assert.equal(press(key).accepted, undefined);
  assert.equal(draft.text, '1000+10%');
  assert.equal(press('=').accepted, undefined);
  assert.equal(draft.text, '1100.00');
  assert.equal(press('OK').accepted, '1100.00');
  press('2'); press('00'); assert.equal(draft.text, '200');
  press('%'); assert.equal(draft.text, '200%');
  press('⌫'); assert.equal(draft.text, '200');
  press('×'); press('5'); press('0'); press('%'); assert.equal(press('OK').accepted, '100.00');
  press('Clear'); press('%'); assert.equal(draft.rejected, true); assert.equal(press('OK').accepted, undefined);
  press('Clear'); press('2'); press('%'); press('%'); assert.equal(draft.rejected, true); assert.equal(press('OK').accepted, undefined);
  press('⌫'); assert.equal(draft.text, '2'); assert.equal(press('OK').accepted, '2.00');
  const invalid = replaceCalculatorDraft(createCalculatorDraft('200', unsigned), '200%%', unsigned);
  assert.equal(invalid.rejected, true);
  assert.equal(pressCalculatorKey(invalid, '%', unsigned).draft, invalid);
  assert.equal(pressCalculatorKey(invalid, 'OK', unsigned).accepted, undefined);
});
