import { createMoney, validateMoney, type Money } from '../../money/money';

/** Ledger-based estimate, not a bank-reported availability or spending authorization.
 * Normal debt-only cards: positive limit and outstanding in [0, limit].
 * The amount stays exact in minor units; utilization rounds half up to
 * hundredths of a percentage point (basis points) for presentation only. */
export function projectCreditCardLimitUsage(creditLimit: Money, outstanding: Money) {
  const limit = validateMoney(creditLimit);
  const debt = validateMoney(outstanding);
  if (limit.currency !== debt.currency || limit.minorUnits <= 0 ||
      debt.minorUnits < 0 || debt.minorUnits > limit.minorUnits) {
    throw new RangeError('Unsupported Credit Card limit or outstanding debt');
  }
  const denominator = BigInt(limit.minorUnits);
  const utilizationBasisPoints = Number((BigInt(debt.minorUnits) * 20000n + denominator) / (denominator * 2n));
  return Object.freeze({
    availableLimit: createMoney(limit.currency, limit.minorUnits - debt.minorUnits),
    utilizationBasisPoints,
  });
}
