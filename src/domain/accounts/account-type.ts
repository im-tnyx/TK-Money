/** Stable financial types; display labels are not financial classifications. */
export const ACCOUNT_CLASSIFICATIONS = Object.freeze({
  cash: 'asset',
  bank: 'asset',
  wallet: 'asset',
  'credit-card': 'liability',
  loan: 'liability', // Borrowed loan only.
  investment: 'asset',
} as const);

export type AccountType = keyof typeof ACCOUNT_CLASSIFICATIONS;
export type AccountClassification = typeof ACCOUNT_CLASSIFICATIONS[AccountType];

export function isAccountType(value: unknown): value is AccountType {
  return typeof value === 'string' && Object.hasOwn(ACCOUNT_CLASSIFICATIONS, value);
}

export function accountClassification(type: unknown): AccountClassification {
  if (!isAccountType(type)) throw new TypeError('Unsupported account type');
  return ACCOUNT_CLASSIFICATIONS[type];
}
