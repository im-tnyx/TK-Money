import type { SyntheticAccountsSnapshot, createSyntheticAccountsOwner } from '../../platform/accounts/synthetic-accounts-owner';
import type { SharedV10CreateCommand } from './application/shared-v6-account-repository';
import type { IntegratedV10Snapshot, createIsolatedV10AccountComposition } from '../../platform/accounts/isolated-account-upgrade-orchestrator';
import { captureBasicLoanCreateSnapshot } from '../../domain/accounts/loan/create-codec';
import { captureBasicInvestmentCreateSnapshot } from '../../domain/accounts/investment/create-codec';
import type { BankLifecycleJournalState } from './application/bank-lifecycle-journal';
import { BANK_MODE_TYPES } from '../../domain/accounts/bank/payment-modes';

type Phase = 'unknown' | 'prepared' | 'committed';
type CreateRecovery = Readonly<{ status: 'unknown' }> | Readonly<{ status: 'prepared' | 'committed'; command: SharedV10CreateCommand }>;
type BankRecovery = Exclude<BankLifecycleJournalState, { status: 'empty' }> | Readonly<{ status: 'unknown' }>;
export type AccountRecoveryAction = 'inspect' | 'resume' | 'cancel' | 'acknowledge';
type Lane = 'legacy' | 'prior-create' | 'create' | 'bank' | 'conflict';
export type AccountRecoveryPresentation = Readonly<{
  lane: Lane; status: Phase; title: string; message: string; blocked: boolean; blockedMessage: string;
  resumeLabel: string; cancelLabel: string; acknowledgeLabel: string;
}>;
const unknownMessage = 'Recovery could not be verified. Retry inspection or restart the test app; do not reset storage.';
const blockedMessage = 'Wait for recovery to finish, or finish or detach the current editor first.';

/** Display the retained contract, never today's balance estimate or a new
 * posting. Fixed v6/v7 Money uses exact integer digits, without rounding. */
function minorMagnitude(minorUnits: number): string {
  const digits = String(Math.abs(minorUnits)).padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}
function describeCreate(command: SharedV10CreateCommand): string {
  const prefix = command.name + ' | ' + command.currency + ' ';
  const date = ' | ' + command.effectiveDate;
  switch (command.kind) {
    case 'cash': return 'Cash: ' + prefix + command.openingAmount + date;
    case 'bank': return 'Bank: ' + prefix + command.openingAmount + date;
    case 'wallet': return 'Wallet: ' + prefix + command.openingAmount + ' recorded opening balance' + date;
    case 'credit-card': return 'Credit Card: ' + prefix +
      ('payloadVersion' in command ? command.outstandingAmount : command.confirmedOpeningDebt) + ' confirmed outstanding debt' + date;
    case 'loan': {
      const { plan } = captureBasicLoanCreateSnapshot(command);
      return 'Loan: ' + prefix + minorMagnitude(plan.baseline.openingAmount.minorUnits) +
        ' recorded outstanding principal' + date + ' | Original principal: ' + command.currency + ' ' +
        command.principal + ' | Start: ' + command.startDate;
    }
    case 'investment': {
      const { plan } = captureBasicInvestmentCreateSnapshot(command);
      return 'Investment: ' + prefix + minorMagnitude(plan.baseline.openingAmount.minorUnits) +
        ' recorded position' + date + ' | Start: ' + command.startDate + ' | Tenure: ' +
        (command.tenure === '' ? 'Not entered' : command.tenure + ' months');
    }
  }
}
function createPresentation(lane: 'legacy' | 'prior-create' | 'create', pending: CreateRecovery, blocked: boolean, version?: number): AccountRecoveryPresentation {
  const message = pending.status === 'unknown' ? unknownMessage :
    (pending.status === 'prepared' ? 'Pending synthetic ' : 'Committed synthetic ') +
      describeCreate(pending.command) +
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

export type IntegratedAccountAction = AccountRecoveryAction | 'initialize' | 'continue-upgrade' | 'inspect-storage';
export type IntegratedAccountStatus = Readonly<{
  message: string | null;
  entryAllowed: boolean;
  recovery: AccountRecoveryPresentation | null;
  rootAction: Readonly<{ action: 'initialize' | 'continue-upgrade' | 'inspect-storage'; label: string }> | null;
}>;
const syntheticNotice = 'Synthetic test storage only. Do not enter real financial data. ';
function status(message: string | null, recovery: AccountRecoveryPresentation | null = null,
    rootAction: IntegratedAccountStatus['rootAction'] = null, entryAllowed = false): IntegratedAccountStatus {
  return Object.freeze({ message: message === null ? null : syntheticNotice + message, entryAllowed, recovery,
    rootAction: rootAction && Object.freeze(rootAction) });
}
function conflictPresentation(): AccountRecoveryPresentation {
  return Object.freeze({ lane: 'conflict', status: 'unknown', title: 'Account Recovery',
    message: 'Conflicting or unverifiable recovery evidence. Do not reset storage or repeat a change.',
    blocked: true, blockedMessage: 'Recovery actions require one verified retained operation.',
    resumeLabel: 'Resume pending change', cancelLabel: 'Cancel pending change', acknowledgeLabel: 'Acknowledge change' });
}

/** Read-only projection for the explicit isolated composition. Legacy UI
 * remains on getAccountRecovery. A busy/editor/stale/terminal view never
 * enables an ordinary entry action. No raw DB diagnostic or receipt keys. */
export function getIntegratedAccountStatus(snapshot: IntegratedV10Snapshot | null | undefined): IntegratedAccountStatus {
  if (!snapshot) return status('Account storage is unavailable.');
  try {
    switch (snapshot.status) {
      case 'idle': return status('Account storage is ready to initialize.', null,
        { action: 'initialize', label: 'Initialize synthetic account storage' });
      case 'probing': return status('Checking the stored database version...');
      case 'validating': return status('Verifying storage V' + snapshot.version + '...');
      case 'migrating': return status('Upgrading storage V' + snapshot.version + ' to V' + snapshot.target + '...');
      case 'continue-required': return status('Storage V' + snapshot.version +
        ' is verified. Continue the upgrade explicitly.', null, { action: 'continue-upgrade', label: 'Continue storage upgrade' });
      case 'inspection-required': return status('Storage outcome requires inspection. Do not repeat a Save or reset storage.', null,
        { action: 'inspect-storage', label: 'Inspect storage' });
      case 'maintenance-recovery': return status('A committed maintenance operation needs verified recovery before account writes. Do not repeat Reset.');
      case 'blocked': return status('Storage could not be verified. Do not reset storage or repeat a change.');
      case 'terminal': return status('Storage connection is unavailable. Restart the test app for exact inspection; do not reset storage.');
      case 'closed': return status('Account storage is closed.');
      case 'ready': return status('Migration-only storage is verified. No account editor is available.');
      case 'recovery': {
        const { pending, version, busy } = snapshot;
        const recovery = pending.lane === 'create' ?
          createPresentation(version === 2 ? 'legacy' : 'prior-create', pending.state, busy, version) :
          bankPresentation(pending.state, busy);
        return status('Resolve the existing V' + version + ' operation before continuing the upgrade.', recovery);
      }
      case 'runtime': {
        const { runtime, value } = snapshot;
        if (runtime.getSnapshot() !== value) return status('Account state changed. Refresh the presentation.');
        if (value.recovery && value.bankRecovery) return status('Account recovery is blocked.', conflictPresentation());
        const blocked = value.status !== 'recovering' || value.busy || !!value.editor;
        if (value.bankRecovery) return status('Bank change recovery is required before new writes.', bankPresentation(value.bankRecovery, blocked));
        if (value.recovery) return status('Account recovery is required before new writes.', createPresentation('create', value.recovery, blocked));
        if (value.status === 'ready' && !value.busy && !value.editor && value.rows !== null) return status(null, null, null, true);
        return status(value.busy || value.editor ? 'An account operation is in progress.' : 'Verified saved accounts are unavailable.');
      }
    }
  } catch {
    // Even a presentation/retained-codec failure cannot produce a usable action.
    return status('Account recovery could not be verified.', conflictPresentation());
  }
}
type IntegratedOwner = Pick<ReturnType<typeof createIsolatedV10AccountComposition>,
  'getSnapshot' | 'initialize' | 'continueUpgrade' | 'inspect' | 'recover'>;

/** Exact displayed root + runtime view admission. Focus is a caller-owned
 * live gate. Claim the operation before haptic/feedback, so a reentrant
 * callback or duplicate tap cannot dispatch a second durable action. */
export function dispatchIntegratedAccountAction(root: IntegratedOwner, snapshot: IntegratedV10Snapshot,
    action: IntegratedAccountAction, isFocused: () => boolean, onAdmitted: () => void): Promise<boolean> | null {
  if (!isFocused() || root.getSnapshot() !== snapshot) return null;
  const view = getIntegratedAccountStatus(snapshot);
  let result: Promise<boolean>;
  if (view.rootAction?.action === action) {
    if (action === 'initialize') result = root.initialize();
    else if (action === 'continue-upgrade') result = root.continueUpgrade(snapshot);
    else if (action === 'inspect-storage') result = root.inspect(snapshot);
    else return null;
  } else {
    if (action === 'initialize' || action === 'continue-upgrade' || action === 'inspect-storage' ||
        !view.recovery || !canRecoverAccount(view.recovery, action)) return null;
    if (snapshot.status === 'recovery') result = root.recover(action, snapshot);
    else if (snapshot.status === 'runtime' && snapshot.runtime.getSnapshot() === snapshot.value) {
      if (view.recovery.lane === 'bank' && snapshot.value.bankRecovery) result = snapshot.runtime.recoverBank(action, snapshot.value.bankRecovery);
      else if (view.recovery.lane === 'create' && snapshot.value.recovery) result = snapshot.runtime.recover(action, snapshot.value.recovery);
      else return null;
    } else return null;
  }
  // Actual owner/runtime publishes its synchronous busy claim before await.
  // An unadmitted action does not produce feedback or a second callback.
  if (root.getSnapshot() === snapshot) return null;
  try { onAdmitted(); } catch { /* Presentation feedback cannot undo admission. */ }
  return result;
}
