import type { SyntheticAccountsSnapshot, createSyntheticAccountsOwner } from '../../platform/accounts/synthetic-accounts-owner';
import type { SharedCreateCommand } from './application/shared-account-repository';
import type { BankLifecycleJournalState } from './application/bank-lifecycle-journal';
import { BANK_MODE_TYPES } from '../../domain/accounts/bank/payment-modes';

type Phase = 'unknown' | 'prepared' | 'committed';
type CreateRecovery = Readonly<{ status: 'unknown' }> | Readonly<{ status: 'prepared' | 'committed'; command: SharedCreateCommand }>;
type BankRecovery = Exclude<BankLifecycleJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
export type AccountRecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';
type Lane = 'legacy' | 'prior-create' | 'create' | 'bank' | 'conflict';
export type AccountRecoveryPresentation = Readonly<{
  lane: Lane; status: Phase; title: string; message: string; blocked: boolean; blockedMessage: string;
  resumeLabel: string; cancelLabel: string; acknowledgeLabel: string;
}>;
const unknownMessage = 'Recovery could not be verified. Retry inspection or restart the test app; do not reset storage.';
const blockedMessage = 'Wait for recovery to finish, or finish or detach the current editor first.';

function createPresentation(lane: 'legacy' | 'prior-create' | 'create', pending: CreateRecovery, blocked: boolean, version?: 2 | 3 | 4): AccountRecoveryPresentation {
  const message = pending.status === 'unknown' ? unknownMessage :
    (pending.status === 'prepared' ? 'Pending synthetic ' : 'Committed synthetic ') +
      (pending.command.kind === 'bank' ? 'Bank: ' : 'Cash: ') +
      pending.command.name + ' | ' + pending.command.currency + ' ' + pending.command.openingAmount + ' | ' + pending.command.effectiveDate +
      (pending.status === 'prepared' ? '. Resume the original Save or cancel the uncommitted intent.' :
        '. Acknowledge the verified saved account; it will not be posted again.');
  return Object.freeze({ lane, status: pending.status, title: version ? 'Account Save Recovery (V' + version + ')' : 'Account Save Recovery',
    message, blocked, blockedMessage, resumeLabel: 'Resume pending Save', cancelLabel: 'Cancel pending Save',
    acknowledgeLabel: 'Acknowledge saved account' });
}

function bankPresentation(pending: BankRecovery, blocked: boolean): AccountRecoveryPresentation {
  let message = unknownMessage;
  if (pending.status !== 'unknown') {
    const command = pending.command;
    let description: string;
    switch (command.kind) {
      case 'bank.rename': description = 'Rename Bank to "' + command.name + '"'; break;
      case 'bank.archive': description = 'Archive Bank account'; break;
      case 'bank.mode.add':
      case 'bank.mode.edit':
        description = (command.kind === 'bank.mode.add' ? 'Add' : 'Edit') + ' payment mode "' + command.mode.name + '" (' +
          (BANK_MODE_TYPES.find(choice => choice.kind === command.mode.kind)?.label ?? command.mode.kind) + ')'; break;
      case 'bank.mode.delete': description = 'Delete payment mode (reference: ' + command.modeId + ')'; break;
    }
    const account = pending.status === 'committed' ? pending.snapshot.account.name : command.accountId;
    message = (pending.status === 'prepared' ? 'Pending synthetic change: ' : 'Committed synthetic change: ') + description +
      ' | Account: ' + account + '. ' + (pending.status === 'prepared'
        ? 'Resume the exact confirmed change or cancel the uncommitted intent.'
        : 'The change is recorded. Acknowledge it after verification; it will not be applied again.');
  }
  return Object.freeze({ lane: 'bank', status: pending.status, title: 'Bank Change Recovery', message, blocked, blockedMessage,
    resumeLabel: 'Resume pending change', cancelLabel: 'Cancel pending change', acknowledgeLabel: 'Acknowledge bank change' });
}

/** Read-only projection of the exclusive owner's observed recovery state.
 * Unknown/corrupt evidence never becomes an actionable command in the UI. */
export function getAccountRecovery(snapshot: SyntheticAccountsSnapshot | null | undefined): AccountRecoveryPresentation | null {
  if (snapshot?.status === 'legacy-recovery') return createPresentation('legacy', snapshot.recovery, snapshot.busy, 2);
  if (snapshot?.status === 'prior-create-recovery') return createPresentation('prior-create', snapshot.recovery, snapshot.busy, snapshot.version);
  if (snapshot?.status !== 'shared') return null;
  const { value } = snapshot;
  if (value.recovery && value.bankRecovery) return Object.freeze({ lane: 'conflict', status: 'unknown', title: 'Account Recovery',
    message: 'Conflicting recovery evidence. Restart the test app and inspect storage; do not reset or repeat a change.',
    blocked: true, blockedMessage: 'Recovery actions are unavailable until the exclusive owner verifies a single pending operation.',
    resumeLabel: 'Resume pending change', cancelLabel: 'Cancel pending change', acknowledgeLabel: 'Acknowledge change' });
  const blocked = value.status !== 'recovering' || value.busy || !!value.editor;
  if (value.bankRecovery) return bankPresentation(value.bankRecovery, blocked);
  if (value.recovery) return createPresentation('create', value.recovery, blocked);
  return null;
}

export function canRecoverAccount(pending: AccountRecoveryPresentation, action: AccountRecoveryAction): boolean {
  if (pending.blocked || pending.lane === 'conflict') return false;
  if (action === 'inspect') return true;
  if (action === 'resume' || action === 'cancel') return pending.status === 'prepared';
  return action === 'acknowledge' && pending.status === 'committed';
}

type RecoveryOwner = Pick<ReturnType<typeof createSyntheticAccountsOwner>, 'getSnapshot' | 'recoverLegacy' | 'recoverPriorCreate'>;

/** Dispatch only against the exact displayed root snapshot and retained intent.
 * No identity allocation or new write entrypoint. Owner/runtime claim the
 * busy gate synchronously; stale/blocked clicks get no feedback or action. */
export function dispatchAccountRecovery(root: RecoveryOwner, snapshot: SyntheticAccountsSnapshot, action: AccountRecoveryAction,
    onAdmitted: () => void): Promise<boolean> | null {
  if (root.getSnapshot() !== snapshot) return null;
  const pending = getAccountRecovery(snapshot);
  if (!pending || !canRecoverAccount(pending, action)) return null;
  if (snapshot.status === 'legacy-recovery' && pending.lane === 'legacy') {
    onAdmitted();
    return root.recoverLegacy(action, snapshot.recovery);
  }
  if (snapshot.status === 'prior-create-recovery' && pending.lane === 'prior-create') {
    onAdmitted();
    return root.recoverPriorCreate(action, snapshot.recovery);
  }
  if (snapshot.status !== 'shared' || snapshot.runtime.getSnapshot() !== snapshot.value) return null;
  if (pending.lane === 'bank' && snapshot.value.bankRecovery) {
    onAdmitted();
    return snapshot.runtime.recoverBank(action, snapshot.value.bankRecovery);
  }
  if (pending.lane === 'create' && snapshot.value.recovery) {
    onAdmitted();
    return snapshot.runtime.recover(action, snapshot.value.recovery);
  }
  return null;
}
