import assert from 'node:assert/strict';
import test from 'node:test';
import { creditCardBillingCycle } from '../../src/domain/accounts/credit-card/billing-cycle';

test('Configured credit card billing windows include closing day and cross calendar months', () => {
  assert.deepEqual(creditCardBillingCycle('2026-12-10', 15), { start: '2026-11-16', end: '2026-12-15' });
  assert.deepEqual(creditCardBillingCycle('2026-12-15', 15), { start: '2026-11-16', end: '2026-12-15' });
  assert.deepEqual(creditCardBillingCycle('2026-12-16', 15), { start: '2026-12-16', end: '2027-01-15' });
  assert.deepEqual(creditCardBillingCycle('2027-01-01', 15), { start: '2026-12-16', end: '2027-01-15' });
});
test('Short months clamp independently including leap years without drifting the configured day', () => {
  assert.deepEqual(creditCardBillingCycle('2027-02-28', 31), { start: '2027-02-01', end: '2027-02-28' });
  assert.deepEqual(creditCardBillingCycle('2028-02-29', 31), { start: '2028-02-01', end: '2028-02-29' });
  assert.deepEqual(creditCardBillingCycle('2028-03-01', 31), { start: '2028-03-01', end: '2028-03-31' });
  assert.deepEqual(creditCardBillingCycle('2027-03-01', 30), { start: '2027-03-01', end: '2027-03-30' });
  assert.deepEqual(creditCardBillingCycle('2027-02-01', 1), { start: '2027-01-02', end: '2027-02-01' });
});
test('Invalid date/day and unrepresentable boundaries do not invent a cycle', () => {
  for (const day of [0, 32, 1.5, NaN]) assert.throws(() => creditCardBillingCycle('2026-12-10', day));
  assert.throws(() => creditCardBillingCycle('2026-02-29', 15));
  assert.equal(creditCardBillingCycle('0001-01-01', 15), null);
  assert.equal(creditCardBillingCycle('9999-12-31', 15), null);
});
