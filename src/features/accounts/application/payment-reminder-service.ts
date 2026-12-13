import { validateAccountId } from '../../../domain/accounts/account-validation';
import { DEFAULT_REMINDER_RULES, type PaymentReminderRule } from '../../../domain/reminders/payment-reminder';
import { validateReminderPreferences, validateReminderSaveCommand, verifyReminderSaveResult,
  type ReminderPreferences, type ReminderSaveCommand, type ReminderSaveResult } from '../../../domain/reminders/payment-reminder-preferences';
import type { NotificationPermission } from '../../../domain/reminders/notification-reconciliation';
import type { ReminderPermissionResult, ReminderSchedulerResult } from '../../../platform/reminders/payment-reminder-scheduler';

export type ReminderPreferencePort = Readonly<{
  read(accountId: string): Promise<ReminderPreferences>;
  save(command: ReminderSaveCommand): Promise<ReminderSaveResult>;
}>;
export type ReminderSchedulingPort = Readonly<{
  reconcile(accountId: string): Promise<ReminderSchedulerResult>;
  requestPermission(): Promise<ReminderPermissionResult>;
}>;

export type ReminderSchedulingOutcome = Readonly<{
  status: 'reconciled' | 'incomplete' | 'permission-required' | 'permission-denied';
  permission: NotificationPermission; pending: number; deferred: number; unresolved: number; expired: number;
}> | Readonly<{
  status: 'retry-required';
  reason: 'scheduler' | 'observation' | 'preference-changed' | 'inconsistent-result';
}>;
type Unavailable = Readonly<{ status: 'unavailable'; accountId: string }>;
export type ReminderEditorResult = Unavailable | Readonly<{
  status: 'loaded'; preferences: ReminderPreferences;
  /** Suggestions only until explicitly saved. Disabled rules stay empty. */
  draftRules: readonly PaymentReminderRule[];
}>;
export type ReminderApplicationSaveResult = Readonly<{
  status: 'save-unconfirmed'; command: ReminderSaveCommand;
}> | Readonly<{
  status: 'confirmed'; persistence: ReminderSaveResult['status']; preferences: ReminderPreferences;
  scheduling: ReminderSchedulingOutcome;
}>;
export type ReminderApplicationReconcileResult = Unavailable | Readonly<{
  status: 'observed'; preferences: ReminderPreferences; scheduling: ReminderSchedulingOutcome;
}>;
export type ReminderApplicationPermissionResult = Unavailable | ReminderPermissionResult;

const same = (a: ReminderPreferences, b: ReminderPreferences) => JSON.stringify(a) === JSON.stringify(b);
const retry = (reason: 'scheduler' | 'observation' | 'preference-changed' | 'inconsistent-result'): ReminderSchedulingOutcome =>
  Object.freeze({ status: 'retry-required', reason });
const unavailable = (accountId: string): Unavailable => Object.freeze({ status: 'unavailable', accountId });
const validCount = (value: unknown): boolean => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

/** One service per exclusive integrating account owner. All reminder reads,
 * Save/recovery commands, reconciliation and explicit permission actions
 * serialize through this admission queue. Other account writers and lifecycle
 * changes must coordinate with the owner too. Scheduler observation reads the
 * repository directly, not via this queue (no re-entrant calls).
 *
 * SQLite and OS notification effects are NOT one transaction. An unconfirmed
 * repository response may have committed: retain the exact command for explicit
 * retry/reload, never generate a replacement identity or start native effects.
 * After confirmed persistence, scheduler failure cannot roll it back. A later
 * reconcile uses actual saved state and OS inventory, not an old effect plan.
 * No live owner, native activation, implicit permission prompt or ledger writes. */
export function createPaymentReminderService(repository: ReminderPreferencePort, scheduler: ReminderSchedulingPort) {
  let tail: Promise<void> = Promise.resolve();
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.then(() => undefined, () => undefined);
    return result;
  }

  async function read(accountId: string): Promise<ReminderPreferences> {
    const preferences = validateReminderPreferences(await repository.read(accountId));
    if (preferences.accountId !== accountId) throw new Error('Unexpected reminder account');
    return preferences;
  }

  async function reconcile(preferences: ReminderPreferences): Promise<ReminderSchedulingOutcome> {
    let result: ReminderSchedulerResult;
    try { result = await scheduler.reconcile(preferences.accountId); }
    catch { return retry('scheduler'); }
    if (!result || result.accountId !== preferences.accountId) return retry('inconsistent-result');
    if (result.status === 'retry-required') return retry('scheduler');
    if (result.preferenceRevision !== preferences.revision) return retry('preference-changed');
    if (![result.retained, result.deferred, result.unresolved, result.expired, result.scheduled, result.cancelled].every(validCount)) {
      return retry('inconsistent-result');
    }
    const incomplete = result.deferred > 0 || result.unresolved > 0 || result.expired > 0;
    if ((result.permission !== 'granted' && result.permission !== 'denied' && result.permission !== 'undetermined') ||
      result.status !== (result.permission === 'denied' ? 'permission-denied' :
        result.permission === 'undetermined' ? 'permission-required' : incomplete ? 'incomplete' : 'reconciled') ||
      (result.permission !== 'granted' && result.retained !== 0) ||
      ((preferences.rules === null || preferences.rules.length === 0) && result.retained !== 0)) return retry('inconsistent-result');
    // Revision alone is insufficient: due-day terms can change independently.
    // Only report reconciliation against the same current stored preference.
    let observed: ReminderPreferences;
    try { observed = await read(preferences.accountId); }
    catch { return retry('observation'); }
    if (!same(observed, preferences)) return retry('preference-changed');
    return Object.freeze({ status: result.status, permission: result.permission, pending: result.retained,
      deferred: result.deferred, unresolved: result.unresolved, expired: result.expired });
  }

  return Object.freeze({
    load(accountId: unknown): Promise<ReminderEditorResult> {
      const id = validateAccountId(accountId);
      return enqueue(async () => {
        try {
          const preferences = await read(id);
          return Object.freeze({ status: 'loaded' as const, preferences, draftRules: preferences.rules ?? DEFAULT_REMINDER_RULES });
        } catch { return unavailable(id); }
      });
    },
    save(input: unknown): Promise<ReminderApplicationSaveResult> {
      const command = validateReminderSaveCommand(input);
      return enqueue(async () => {
        let saved: ReminderSaveResult;
        try { saved = verifyReminderSaveResult(await repository.save(command), command); }
        catch { return Object.freeze({ status: 'save-unconfirmed' as const, command }); }
        // Persistence is already confirmed; never turn scheduling failure into
        // a failed database Save or repeat the preference write automatically.
        const scheduling = await reconcile(saved.preferences);
        return Object.freeze({ status: 'confirmed' as const, persistence: saved.status, preferences: saved.preferences, scheduling });
      });
    },
    reconcile(accountId: unknown): Promise<ReminderApplicationReconcileResult> {
      const id = validateAccountId(accountId);
      return enqueue(async () => {
        let preferences: ReminderPreferences;
        try { preferences = await read(id); }
        catch { return unavailable(id); }
        return Object.freeze({ status: 'observed' as const, preferences, scheduling: await reconcile(preferences) });
      });
    },
    /** Explicit user permission action, only for an available verified target.
     * A grant does not save or schedule anything; caller can reconcile later. */
    requestPermission(accountId: unknown): Promise<ReminderApplicationPermissionResult> {
      const id = validateAccountId(accountId);
      return enqueue(async () => {
        try { await read(id); }
        catch { return unavailable(id); }
        try {
          const result = await scheduler.requestPermission();
          if (result.status === 'observed' && (result.permission === 'granted' || result.permission === 'denied' || result.permission === 'undetermined')) {
            return Object.freeze({ status: 'observed' as const, permission: result.permission });
          }
        } catch { /* Do not expose native error details. */ }
        return Object.freeze({ status: 'retry-required' as const });
      });
    },
  });
}
