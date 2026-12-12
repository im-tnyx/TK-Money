import { accountAmountLimits, isAccountAmountDraft } from './amount-policy';
import { parseMoney } from './parser';

export type CalculatorKey = '+' | '-' | '×' | '÷' | '%' | '=' | '.' | '⌫' | 'Clear' | 'OK' | '0' | '00' | '000' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type CalculatorPolicy = Readonly<{ currency: string; allowNegative: boolean }>;
export type CalculatorDraft = Readonly<{ text: string; error: string | null; rejected: boolean; replaceOnDigit: boolean }>;
export type CalculatorStep = Readonly<{ draft: CalculatorDraft; accepted?: string }>;
export type CalculatorClassification = Readonly<{ kind: 'amount' | 'blank'; amount: string }> |
  Readonly<{ kind: 'expression' | 'invalid' }>;
type Fraction = Readonly<{ numerator: bigint; denominator: bigint }>;
const MAX_EXPRESSION_LENGTH = 128;
const MAX_TERMS = 16;
const operators = /[+\-×÷]/;
const completeDecimal = /^[0-9]+(?:\.[0-9]+)?$/;
function normalize(text: string): string {
  return text.replace(/−/g, '-').replace(/\*/g, '×').replace(/\//g, '÷');
}
function assertDraft(text: string, policy: CalculatorPolicy): void {
  if (text.length > MAX_EXPRESSION_LENGTH) throw new Error('Expression is too long.');
  const negative = text.startsWith('-');
  if (negative && !policy.allowNegative) throw new Error('Negative amounts are not allowed.');
  const terms = (negative ? text.slice(1) : text).split(operators);
  if (terms.length > MAX_TERMS) throw new Error('Too many calculation terms.');
  for (const [index, term] of terms.entries()) {
    const percent = term.endsWith('%');
    const amount = percent ? term.slice(0, -1) : term;
    if (!isAccountAmountDraft(policy.currency, amount) ||
        ((percent || index < terms.length - 1) && !completeDecimal.test(amount))) {
      throw new Error('Use valid amounts within the currency precision and digit limit.');
    }
  }
}
function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  while (b !== 0n) { const remainder = a % b; a = b; b = remainder; }
  return a;
}
function fraction(numerator: bigint, denominator: bigint): Fraction {
  if (denominator === 0n) throw new Error('Cannot divide by zero.');
  if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
  const divisor = gcd(numerator, denominator);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}
function decimal(text: string): Fraction {
  const percent = text.endsWith('%');
  const amount = percent ? text.slice(0, -1) : text;
  if (!completeDecimal.test(amount)) throw new Error('Complete the amount or expression.');
  const [whole, part = ''] = amount.split('.');
  return fraction(BigInt(whole + part), 10n ** BigInt(part.length + (percent ? 2 : 0)));
}
function operate(left: Fraction, right: Fraction, operator: string): Fraction {
  const { numerator: a, denominator: b } = left;
  const { numerator: c, denominator: d } = right;
  switch (operator) {
    case '+': return fraction(a * d + c * b, b * d);
    case '-': return fraction(a * d - c * b, b * d);
    case '×': return fraction(a * c, b * d);
    case '÷': return fraction(a * d, b * c);
    default: throw new Error('Invalid operator.');
  }
}
/** Exact rational intermediates and normal precedence. A postfix percent is
 * its operand / 100. Immediately after + or -, it is relative to the
 * accumulated left-hand subtotal (1000 + 10% = 1100). Multiplication and
 * division continue to use ordinary ratios. Never execute code or round. */
export function evaluateAmountExpression(input: string, policy: CalculatorPolicy): string {
  const text = normalize(input);
  assertDraft(text, policy);
  const negative = text.startsWith('-');
  const parts = (negative ? text.slice(1) : text).split(/([+\-×÷])/);
  let term = decimal(parts[0]);
  if (negative) term = fraction(-term.numerator, term.denominator);
  let sum = fraction(0n, 1n);
  let pending = '+';
  for (let index = 1; index < parts.length; index += 2) {
    const operator = parts[index], operand = parts[index + 1] ?? '';
    const next = decimal(operand);
    if (operator === '×' || operator === '÷') term = operate(term, next, operator);
    else {
      sum = operate(sum, term, pending);
      pending = operator;
      term = operand.endsWith('%') ? operate(sum, next, '×') : next;
    }
  }
  const result = operate(sum, term, pending);
  const { precision, openingMagnitude } = accountAmountLimits(policy.currency);
  const scale = 10n ** BigInt(precision);
  const scaled = result.numerator * scale;
  if (scaled % result.denominator !== 0n) throw new Error('Result exceeds currency precision. Adjust the calculation.');
  const units = scaled / result.denominator;
  if (units < 0n && !policy.allowNegative) throw new Error('Negative amounts are not allowed.');
  const magnitude = units < 0n ? -units : units;
  if (magnitude > BigInt(openingMagnitude)) throw new Error('Amount exceeds the allowed limit.');
  const canonical = (units < 0n ? '-' : '') + String(magnitude / scale) +
    (precision ? '.' + String(magnitude % scale).padStart(precision, '0') : '');
  if (!isAccountAmountDraft(policy.currency, canonical, policy.allowNegative)) throw new Error('Invalid amount.');
  parseMoney(policy.currency, canonical, policy.allowNegative);
  return canonical;
}
function valid(text: string, replaceOnDigit = false): CalculatorDraft {
  return { text, error: null, rejected: false, replaceOnDigit };
}
function message(error: unknown): string { return error instanceof Error ? error.message : 'Invalid amount.'; }
export function createCalculatorDraft(value: string, policy: CalculatorPolicy): CalculatorDraft {
  assertDraft(value, policy);
  return valid(value, value !== '');
}
/** Save may accept a complete literal, never implicitly evaluate an expression.
 * A leading unary minus belongs to the literal. Blank meaning stays with the
 * destination form's required/optional policy. Rejected retained text is unsafe. */
export function classifyCalculatorDraft(draft: CalculatorDraft, policy: CalculatorPolicy): CalculatorClassification {
  if (draft.rejected || draft.error !== null) return { kind: 'invalid' };
  if (draft.text === '') return { kind: 'blank', amount: '' };
  const text = normalize(draft.text);
  try {
    assertDraft(text, policy);
    if (/^-?[0-9]+(?:\.[0-9]+)?$/.test(text)) {
      return { kind: 'amount', amount: evaluateAmountExpression(text, policy) };
    }
    // Evaluation here is a validity check only: even a complete, exact
    // expression must first receive an explicit '=' or OK from the user.
    evaluateAmountExpression(text, policy);
    return { kind: 'expression' };
  } catch { return { kind: 'invalid' }; }
}
/** Reject whole invalid edits. OK remains blocked until a valid correction. */
export function replaceCalculatorDraft(draft: CalculatorDraft, input: string, policy: CalculatorPolicy): CalculatorDraft {
  try {
    const text = normalize(input);
    assertDraft(text, policy);
    return valid(text);
  } catch (error) {
    return { ...draft, rejected: true, replaceOnDigit: false, error: message(error) };
  }
}
export function pressCalculatorKey(draft: CalculatorDraft, key: CalculatorKey, policy: CalculatorPolicy): CalculatorStep {
  if (key === 'Clear') return { draft: valid('') };
  if (key === '⌫') return { draft: replaceCalculatorDraft(draft, draft.text.slice(0, -1), policy) };
  if (key === '=' || key === 'OK') {
    if (draft.rejected) return { draft };
    try {
      // Preserve blank: existing required/optional field policy decides meaning.
      if (key === 'OK' && draft.text === '') return { draft: valid(''), accepted: '' };
      const result = evaluateAmountExpression(draft.text, policy);
      return { draft: valid(result, true), ...(key === 'OK' ? { accepted: result } : {}) };
    } catch (error) {
      return { draft: { ...draft, error: message(error) } };
    }
  }
  let next = draft.text;
  if (key === '%') {
    // Percentage is a postfix operator, not a new digit or implicit amount.
    // A rejected prior edit must be corrected before adding a percentage.
    if (draft.rejected) return { draft };
    return { draft: replaceCalculatorDraft(draft, next + '%', policy) };
  }
  if (operators.test(key)) {
    if (next === '' || next === '-') {
      if (key !== '-' || !policy.allowNegative) return { draft: { ...draft, rejected: true, error: 'Enter an amount first.' } };
      next = '-';
    } else next = next.replace(/[+\-×÷]$/, '') + key;
  } else {
    if (draft.replaceOnDigit) next = '';
    const tail = (next.startsWith('-') ? next.slice(1) : next).split(operators).at(-1) ?? '';
    if (key === '.') next += tail === '' ? '0.' : '.';
    else if (tail === '' || tail === '0') next = next.slice(0, next.length - tail.length) + key.replace(/^0+(?=[0-9])/, '');
    else next += key;
  }
  return { draft: replaceCalculatorDraft(draft, next, policy) };
}
