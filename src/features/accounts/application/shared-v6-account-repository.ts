import type { CreditCardCreateCommand, CreditCardMetadata } from '../../../domain/accounts/credit-card/create-command';
import type { Money } from '../../../domain/money/money';
import type { CashLifecycleCommand } from '../../../domain/accounts/cash/lifecycle-command';
import type { CashLifecycleResult } from './cash-repository';
import type { SharedAccountRow, SharedCreateCommand } from './shared-account-repository';
import type { BankLifecycleJournal, BankLifecycleJournalState } from './bank-lifecycle-journal';

export type SharedV6CreateCommand = SharedCreateCommand | CreditCardCreateCommand;
export type CreateJournalState<C extends SharedV6CreateCommand> = Readonly<{ status: 'empty' }> |
  Readonly<{ status: 'prepared'; command: C }> |
  Readonly<{ status: 'committed'; command: C; accountId: string }>;
export type CreateStageResult<C extends SharedV6CreateCommand> = CreateJournalState<C> |
  Readonly<{ status: 'replayed'; accountId: string }>;
export type SharedV6JournalState = CreateJournalState<SharedV6CreateCommand>;
export type SharedV6StageResult = CreateStageResult<SharedV6CreateCommand>;
export type SharedV6AccountRow = SharedAccountRow & Readonly<{
  cardMetadata?: CreditCardMetadata;
  cardDebt?: Readonly<{ outstanding: Money; balancePayable: null }>;
}>;

/** Shared application boundary. No native connection or SQLite session.
 * The V6 port can atomically inspect both lanes; legacy ports keep their
 * exact existing public contracts and receipt semantics. */
export type AccountRuntimeRepository<C extends SharedV6CreateCommand, R extends SharedAccountRow> = Readonly<{
  inspect(): Promise<CreateJournalState<C>>;
  stage(command: C): Promise<CreateStageResult<C>>;
  commit(command: C): Promise<CreateJournalState<C>>;
  cancel(command: C): Promise<void>;
  acknowledge(command: C): Promise<void>;
  list(): Promise<readonly R[]>;
  manageCash(command: CashLifecycleCommand): Promise<CashLifecycleResult>;
}>;
export type SharedV6AccountRepository = Omit<AccountRuntimeRepository<SharedV6CreateCommand, SharedV6AccountRow>, 'inspect'> &
  Readonly<{
    inspect(): Promise<Readonly<{ create: SharedV6JournalState; bankLifecycle: BankLifecycleJournalState }>>;
    resume(command: SharedV6CreateCommand): Promise<SharedV6JournalState>;
    bankLifecycle: BankLifecycleJournal;
  }>;
