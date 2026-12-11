/** Shared draft grammar only; no minimum duration or maturity semantics. */
export const INVESTMENT_TENURE_MAX_LENGTH = 3;

export function isInvestmentTenure(value: unknown): value is string {
  return typeof value === 'string' && value.length <= INVESTMENT_TENURE_MAX_LENGTH && !/[^0-9]/.test(value);
}
