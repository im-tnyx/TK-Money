import type { BankLifecycleCommand, BankLifecycleSnapshot } from '../../../domain/accounts/bank/lifecycle-command';

/** Confirmed metadata intent; the owner allocates the operation identity. */
export type BankMetadataIntent = Readonly<{ accountId: string; expectedRevision: number }> &
  (Readonly<{ kind: 'bank.rename'; name: string }> | Readonly<{ kind: 'bank.archive' }>);

export type BankLifecycleBlockedReason = 'key-conflict' | 'not-found' | 'invalid-command' | 'stale' | 'archived' |
  'nonzero-balance' | 'mode-not-found' | 'duplicate-mode' | 'mode-limit';
export type BankLifecycleJournalState = Readonly<{ status: 'empty' }> |
  Readonly<{ status: 'prepared'; command: BankLifecycleCommand }> |
  Readonly<{ status: 'committed'; command: BankLifecycleCommand; snapshot: BankLifecycleSnapshot; outcome: 'updated' | 'unchanged' }>;
export type BankLifecycleStageResult = BankLifecycleJournalState |
  Readonly<{ status: 'blocked'; reason: BankLifecycleBlockedReason }> |
  Readonly<{ status: 'replayed' }>;

/** Same exclusive manager and shared runtime as creation. No independent UI writer. */
export type BankLifecycleJournal = Readonly<{
  inspect(): Promise<BankLifecycleJournalState>;
  stage(command: BankLifecycleCommand): Promise<BankLifecycleStageResult>;
  commit(command: BankLifecycleCommand): Promise<BankLifecycleJournalState>;
  cancel(command: BankLifecycleCommand): Promise<void>;
  acknowledge(command: BankLifecycleCommand): Promise<void>;
}>;
