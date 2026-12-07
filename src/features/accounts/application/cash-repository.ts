import type { Account } from '../../../domain/accounts/account';
import type { CashCreateCommand } from '../../../domain/accounts/cash/create-command';
import type { CashLifecycleCommand } from '../../../domain/accounts/cash/lifecycle-command';
import type { Money } from '../../../domain/money/money';

export type CashCreateResult = Readonly<{ status: 'created' | 'replayed'; accountId: string }> | Readonly<{ status: 'conflict' }>;
export type CashLifecycleResult = Readonly<{ status: 'updated' | 'unchanged'; account: Account }> |
  Readonly<{ status: 'not-found' | 'wrong-type' | 'archived' | 'stale' | 'nonzero-balance' }>;
export type CashAccountRow = Readonly<{ account: Account; balance: Money }>;

/** Candidate port; production composition and admission remain gated. */
export type CashRepository = Readonly<{
  create(command: CashCreateCommand): Promise<CashCreateResult>;
  manage(command: CashLifecycleCommand): Promise<CashLifecycleResult>;
  list(): Promise<readonly CashAccountRow[]>;
}>;
