import type { Account } from '../../../domain/accounts/account';
import type { BankCreateCommand } from '../../../domain/accounts/bank/create-command';
import type { BankPaymentMode } from '../../../domain/accounts/bank/payment-modes';
import type { CashCreateCommand } from '../../../domain/accounts/cash/create-command';
import type { CashLifecycleCommand } from '../../../domain/accounts/cash/lifecycle-command';
import type { Money } from '../../../domain/money/money';
import type { CashLifecycleResult } from './cash-repository';

export type SharedCreateCommand = CashCreateCommand | BankCreateCommand;
export type SharedAccountRow = Readonly<{ account: Account; balance: Money; paymentModes: readonly BankPaymentMode[]; bankRevision?: number }>;
export type SharedJournalState = Readonly<{ status: 'empty' }> |
  Readonly<{ status: 'prepared'; command: SharedCreateCommand }> |
  Readonly<{ status: 'committed'; command: SharedCreateCommand; accountId: string }>;
export type SharedStageResult = SharedJournalState | Readonly<{ status: 'replayed'; accountId: string }>;

/** One injected journal owner; screens never receive SQL sessions. */
export type SharedAccountRepository = Readonly<{
  inspect(): Promise<SharedJournalState>;
  stage(command: SharedCreateCommand): Promise<SharedStageResult>;
  commit(command: SharedCreateCommand): Promise<SharedJournalState>;
  cancel(command: SharedCreateCommand): Promise<void>;
  acknowledge(command: SharedCreateCommand): Promise<void>;
  list(): Promise<readonly SharedAccountRow[]>;
  manageCash(command: CashLifecycleCommand): Promise<CashLifecycleResult>;
}>;
