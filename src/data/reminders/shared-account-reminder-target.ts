import { validateAccountId } from '../../domain/accounts/account-validation';
import { validateReminderDueDay } from '../../domain/reminders/payment-reminder-preferences';
import { loadVerifiedV8SharedHistoryUnderOwnerSchema, loadVerifiedV10SharedHistory, requireSharedEvidence } from '../accounts/shared-storage-evidence';
import type { ReadSession } from '../sqlite/database';
import type { VerifyReminderTarget } from './payment-reminder-repository';

/** V8-history-compatible account evidence adapter, not a migration or a
 * live owner. The integrating versioned owner must provide its exact FULL
 * schema verifier for the actual version (including the reminder table).
 * Never hide additional schema objects or spoof user_version to reuse V8.
 * Both this gate and the repository use the caller's same transaction.
 * Do not call another database manager or readHistory from this callback.
 *
 * Pending account-create or Bank lifecycle intents block all reminder
 * admission, even if they involve a different account. The regular owner
 * must recover them explicitly first. No financial mutations or repair. */
export function createV8HistoryReminderTargetVerifier(verifyExactOwnerSchema: (session: ReadSession) => Promise<void>): VerifyReminderTarget {
  return async (session, accountId) => {
    const id = validateAccountId(accountId);
    // The full owner schema gate and V8-compatible history verifier run on
    // this actual session/version before any target facts are accepted.
    const verified = await loadVerifiedV8SharedHistoryUnderOwnerSchema(session, verifyExactOwnerSchema);
    requireSharedEvidence(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
    requireSharedEvidence(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
    const account = verified.history.accounts.find(row => row.id === id);
    if (!account || account.type !== 'credit-card' || account.status !== 'active') return null;
    const legacy = verified.cardSnapshots.get(id);
    const outstanding = verified.outstandingCardSnapshots.get(id);
    requireSharedEvidence((legacy !== undefined) !== (outstanding !== undefined));
    const metadata = outstanding?.plan.metadata ?? legacy?.plan.metadata;
    requireSharedEvidence(metadata);
    return Object.freeze({ account, dueDay: validateReminderDueDay(metadata.dueDay) });
  };
}

/** Live V11 owner: include Loan and Investment evidence in the same history
 * verification, even when the selected target is a Credit Card. */
export function createV10HistoryReminderTargetVerifier(verifyExactOwnerSchema: (session: ReadSession) => Promise<void>): VerifyReminderTarget {
  return async (session, accountId) => {
    await verifyExactOwnerSchema(session);
    const verified = await loadVerifiedV10SharedHistory(session);
    requireSharedEvidence(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
    requireSharedEvidence(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
    const account = verified.history.accounts.find(row => row.id === validateAccountId(accountId));
    if (!account || account.type !== 'credit-card' || account.status !== 'active') return null;
    const legacy = verified.cardSnapshots.get(account.id), outstanding = verified.outstandingCardSnapshots.get(account.id);
    requireSharedEvidence((legacy !== undefined) !== (outstanding !== undefined));
    const metadata = outstanding?.plan.metadata ?? legacy?.plan.metadata;
    requireSharedEvidence(metadata);
    return Object.freeze({ account, dueDay: validateReminderDueDay(metadata.dueDay) });
  };
}
