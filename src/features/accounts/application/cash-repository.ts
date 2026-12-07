import type { Account } from '../../../domain/accounts/account';
import type { CashCreateCommand } from '../../../domain/accounts/cash/create-command';
import type { Money } from '../../../domain/money/money';

export type CashCreateResult = Readonly<{ status: 'created' | 'replayed'; accountId: string }> | Readonly<{ status: 'conflict' }>;
export type CashAccountRow = Readonly<{ account: Account; balance: Money }>;

/** Candidate port; production composition and admission remain gated. */
export type CashRepository = Readonly<{
  create(command: CashCreateCommand): Promise<CashCreateResult>;
  list(): Promise<readonly CashAccountRow[]>;
}>;
