import type { WalletCreateCommand } from '../../../domain/accounts/wallet/create-codec';
import type { CreditCardCreateCommand, CreditCardMetadata } from '../../../domain/accounts/credit-card/create-command';
import type { CreditCardOutstandingCreateCommand, CreditCardOutstandingMetadata } from '../../../domain/accounts/credit-card/outstanding-create-codec';
import type { projectCreditCardLimitUsage } from '../../../domain/accounts/credit-card/limit-usage';
import type { Money } from '../../../domain/money/money';
import type { CashLifecycleCommand } from '../../../domain/accounts/cash/lifecycle-command';
import type { CashLifecycleResult } from './cash-repository';
import type { SharedAccountHistory } from './account-history';
import type { SharedAccountRow, SharedCreateCommand } from './shared-account-repository';
import type { BankLifecycleJournal, BankLifecycleJournalState } from './bank-lifecycle-journal';

export type SharedV6CreateCommand = SharedCreateCommand | CreditCardCreateCommand;
export type SharedV7CreateCommand = SharedV6CreateCommand | CreditCardOutstandingCreateCommand;
export type SharedV8CreateCommand = SharedV7CreateCommand | WalletCreateCommand;
export type CreateJournalState<C extends SharedV8CreateCommand> = Readonly<{ status: 'empty' }> |
  Readonly<{ status: 'prepared'; command: C }> |
  Readonly<{ status: 'committed'; command: C; accountId: string }>;
export type CreateStageResult<C extends SharedV8CreateCommand> = CreateJournalState<C> |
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
export type AccountRuntimeRepository<C extends SharedV8CreateCommand, R extends SharedAccountRow> = Readonly<{
  inspect(): Promise<CreateJournalState<C>>;
  stage(command: C): Promise<CreateStageResult<C>>;
  commit(command: C): Promise<CreateJournalState<C>>;
  cancel(command: C): Promise<void>;
  acknowledge(command: C): Promise<void>;
  list(): Promise<readonly R[]>;
  manageCash(command: CashLifecycleCommand): Promise<CashLifecycleResult>;
}>;
export type VersionedAccountJournal<C extends SharedV8CreateCommand, R extends SharedAccountRow> =
  Omit<AccountRuntimeRepository<C, R>, 'inspect'> & Readonly<{
    inspect(): Promise<Readonly<{ create: CreateJournalState<C>; bankLifecycle: BankLifecycleJournalState }>>;
    resume(command: C): Promise<CreateJournalState<C>>;
    bankLifecycle: BankLifecycleJournal;
  }>;
export type SharedV6AccountRepository = VersionedAccountJournal<SharedV6CreateCommand, SharedV6AccountRow>;
export type SharedV7JournalState = CreateJournalState<SharedV7CreateCommand>;
export type SharedV7StageResult = CreateStageResult<SharedV7CreateCommand>;
/** Distinct retained manual and new calculated metadata lanes. The v4 row
 * never claims a manual available-limit observation. */
export type SharedV7AccountRow = SharedV6AccountRow & Readonly<{
  outstandingCardMetadata?: CreditCardOutstandingMetadata;
  cardLimitUsage?: ReturnType<typeof projectCreditCardLimitUsage>;
}>;
export type SharedV7AccountRepository = VersionedAccountJournal<SharedV7CreateCommand, SharedV7AccountRow> & Readonly<{
  readHistory(accountId: string): Promise<SharedAccountHistory | null>;
}>;

/** Wallet adds no metadata fields or parallel row shape. */
export type SharedV8AccountRow = SharedV7AccountRow;
export type SharedV8JournalState = CreateJournalState<SharedV8CreateCommand>;
export type SharedV8StageResult = CreateStageResult<SharedV8CreateCommand>;
export type SharedV8AccountRepository = VersionedAccountJournal<SharedV8CreateCommand, SharedV8AccountRow> & Readonly<{
  readHistory(accountId: string): Promise<SharedAccountHistory | null>;
}>;
