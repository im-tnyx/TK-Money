import type { CashListSnapshot } from './groups/cash/cash-list-controller';
import type { BankManagementView } from './bank-management-intent';

export function outcomeMessage(state: CashListSnapshot['management'], kind: 'rename' | 'archive'): string {
  if (state.status !== 'settled') return 'The outcome could not be verified. Check recovery on Account before trying again.';
  if (state.outcome === 'uncertain') return 'The change could not be verified. Check recovery on Account; do not repeat the change automatically.';
  const message = state.outcome === 'updated' ? (kind === 'rename' ? 'Cash account renamed.' : 'Cash account archived. History retained.')
    : state.outcome === 'unchanged' ? 'Account name unchanged.'
    : state.outcome === 'nonzero-balance' ? 'Archive blocked: the current balance is not zero.'
    : 'The account changed or is no longer active. Select it again.';
  return state.refresh === 'success' ? message : message + ' Account refresh failed. Retry the list refresh before another change.';
}

export function bankOutcomeMessage(state: BankManagementView, kind: 'rename' | 'archive'): string {
  const result = state.bankManagement;
  if (state.status !== 'ready' || state.recovery || state.bankRecovery || result?.status !== 'settled' || result.outcome === 'uncertain')
    return 'The change could not be verified. Check recovery on Account; do not repeat the change automatically.';
  return result.outcome === 'updated' ? (kind === 'rename' ? 'Bank account renamed.' : 'Bank account archived. History retained.')
    : result.outcome === 'unchanged' ? 'Account name unchanged.'
    : result.outcome === 'replayed' ? 'This change was already recorded. Account list refreshed.'
    : result.outcome === 'nonzero-balance' ? 'Archive blocked: the current balance is not zero.'
    : result.outcome === 'key-conflict' ? 'Change blocked by an operation identity conflict. No new change was applied.'
    : 'The account changed or is no longer eligible. Select it again.';
}

