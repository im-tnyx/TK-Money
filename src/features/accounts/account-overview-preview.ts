import { createMoney } from '../../domain/money/money';
import type { AccountType } from '../../domain/accounts/account-type';
import type { AccountBalanceRow } from './account-overview';

/** Explicit synthetic layout examples only. Never a repository, draft, or persisted account. */
export function sampleAccountOverview(): readonly AccountBalanceRow[] {
  const examples: readonly (readonly [AccountType, string, number])[] = [
    ['cash', 'Pocket Cash', 250000], ['cash', 'Home Cash', 1000000],
    ['bank', 'Savings Account', 7500000], ['wallet', 'Digital Wallet', 250000],
    ['credit-card', 'Sample Credit Card', -800000], ['loan', 'Sample Loan', -2000000],
    ['investment', 'Sample Investment', 3500000],
  ];
  return examples.map(([type, name, minorUnits], index) => ({ account: { id: 'sample-' + index, type, name, currency: 'INR', status: 'active' }, balance: createMoney('INR', minorUnits) }));
}
