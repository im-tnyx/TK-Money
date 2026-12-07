import { createMoney } from '../../domain/money/money';
import type { AccountType } from '../../domain/accounts/account-type';
import type { EventKind } from '../../domain/ledger/event-type';
import type { AccountHistory } from './application/account-history';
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

/** A separate synthetic movement timeline for each sample ID; never a posting fixture. */
export function sampleAccountHistory(accountId: string): AccountHistory | null {
  const row = sampleAccountOverview().find(item => item.account.id === accountId);
  if (!row) return null;
  const { account, balance } = row;
  const entries: readonly (readonly [EventKind, string, string, number])[] = [
    ['opening', '2026-12-05', '2026-12-05T09:00:00.000Z', balance.minorUnits - 10000],
    ['transfer', '2026-12-07', '2026-12-07T10:00:00.000Z', 15000],
    ['transfer', '2026-12-07', '2026-12-07T12:00:00.000Z', -5000],
  ];
  return { account, balance, movements: entries.map(([kind, effectiveDate, recordedAt, minorUnits], index) => ({
    id: account.id + '-entry-' + index, accountId: account.id, kind, effectiveDate, recordedAt, money: createMoney(account.currency, minorUnits),
  })) };
}
