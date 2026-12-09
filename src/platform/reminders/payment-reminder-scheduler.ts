import { validateAccountId } from '../../domain/accounts/account-validation';
import { MAX_REMINDER_MONTHS, MAX_REMINDER_RULES, type ReminderCivilTime } from '../../domain/reminders/payment-reminder';
import { PAYMENT_REMINDER_NAMESPACE, planReminderReconciliation, type NotificationPermission, type PendingNotification,
  type ReminderNotificationRequest, type ReminderReconciliationPlan, type ReminderSchedulePreference,
  type ResolveReminderTrigger } from '../../domain/reminders/notification-reconciliation';

/** Bound work per explicit invocation, not a claim about OS notification limits. */
export const MAX_NOTIFICATION_EFFECTS_PER_RUN = 64;
const MAX_CANDIDATES = MAX_REMINDER_MONTHS * MAX_REMINDER_RULES;

export type ReminderSchedulerObservation = Readonly<{
  preference: ReminderSchedulePreference;
  permission: NotificationPermission;
  firstDueMonth: string; monthCount: number; after: ReminderCivilTime; now: string;
  pending: readonly PendingNotification[];
  resolveTrigger: ResolveReminderTrigger;
}>;

/** Trusted, injected platform/application boundary. One composition owner
 * supplies fresh verified preferences (including idle account recovery),
 * coherent civil/UTC time, timezone resolution and actual normalized global
 * native inventory. Never substitute defaults, a cached empty list or denial
 * for a failed read. Ownership and actual native triggers must be verified by
 * the adapter; unknown requests are 'other'. Only this owner may write owned
 * requests; preference writers must coordinate with its admission boundary.
 * The OS cannot participate in a SQLite transaction, so every effect is
 * confirmed against a fresh observation and uncertainty stops execution. */
export type PaymentReminderSchedulerPort = Readonly<{
  observe(accountId: string): Promise<ReminderSchedulerObservation>;
  readPermission(): Promise<NotificationPermission>;
  requestPermission(): Promise<void>;
  schedule(request: ReminderNotificationRequest): Promise<string>;
  cancel(notificationId: string): Promise<void>;
}>;

export type ReminderSchedulerResult = Readonly<{
  status: 'reconciled' | 'incomplete' | 'permission-required' | 'permission-denied';
  accountId: string; preferenceRevision: number; permission: NotificationPermission;
  retained: number; scheduled: number; cancelled: number;
  deferred: number; unresolved: number; expired: number;
}> | Readonly<{
  status: 'retry-required'; accountId: string;
  reason: 'observation' | 'effect' | 'verification' | 'work-limit';
  scheduled: number; cancelled: number;
}>;
export type ReminderPermissionResult = Readonly<{ status: 'observed'; permission: NotificationPermission }> |
  Readonly<{ status: 'retry-required' }>;

type Observation = Readonly<{ plan: ReminderReconciliationPlan; pending: readonly PendingNotification[] }>;
function permission(value: unknown): NotificationPermission {
  if (value !== 'granted' && value !== 'denied' && value !== 'undetermined') throw new Error('Invalid permission observation');
  return value;
}

/** Application-allocated device-wide budget (shared with unrelated pending
 * requests). The platform owner must choose its actual supported budget and
 * share one scheduler instance across all accounts. No automatic prompt,
 * background timer, retries, native import, notification text or ledger write. */
export function createPaymentReminderScheduler(port: PaymentReminderSchedulerPort, devicePendingBudget: number) {
  if (!Number.isSafeInteger(devicePendingBudget) || devicePendingBudget < 0 || devicePendingBudget > MAX_CANDIDATES) {
    throw new RangeError('Invalid notification budget');
  }
  let tail: Promise<void> = Promise.resolve();
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.then(() => undefined, () => undefined);
    return result;
  }

  async function observe(accountId: string): Promise<Observation> {
    const snapshot = await port.observe(accountId);
    const pending = snapshot.pending;
    if (!Array.isArray(pending)) throw new Error('Invalid notification observation');
    const otherCount = pending.filter(row => row.owner !== PAYMENT_REMINDER_NAMESPACE || row.accountId !== accountId).length;
    const capacity = Math.max(0, devicePendingBudget - otherCount);
    const plan = planReminderReconciliation({
      preference: snapshot.preference, permission: snapshot.permission,
      firstDueMonth: snapshot.firstDueMonth, monthCount: snapshot.monthCount, after: snapshot.after, now: snapshot.now,
      capacity, pending,
    }, snapshot.resolveTrigger);
    if (plan.accountId !== accountId) throw new Error('Invalid reminder target observation');
    return { plan, pending };
  }

  async function reconcile(accountId: string): Promise<ReminderSchedulerResult> {
    let scheduled = 0, cancelled = 0;
    const retry = (reason: 'observation' | 'effect' | 'verification' | 'work-limit'): ReminderSchedulerResult =>
      Object.freeze({ status: 'retry-required', accountId, reason, scheduled, cancelled });
    let current: Observation;
    try { current = await observe(accountId); }
    catch { return retry('observation'); }
    for (let effects = 0; ; effects++) {
      const { plan } = current;
      if (plan.cancel.length === 0 && plan.schedule.length === 0) {
        const status = plan.permission === 'denied' ? 'permission-denied' :
          plan.permission === 'undetermined' ? 'permission-required' :
          plan.deferred || plan.unresolved || plan.expired ? 'incomplete' : 'reconciled';
        return Object.freeze({ status, accountId, preferenceRevision: plan.preferenceRevision, permission: plan.permission,
          retained: plan.retain.length, scheduled, cancelled, deferred: plan.deferred, unresolved: plan.unresolved, expired: plan.expired });
      }
      if (effects >= MAX_NOTIFICATION_EFFECTS_PER_RUN) return retry('work-limit');
      // One effect at a time: cancellations always precede new schedules.
      // Never use a remaining action from an older plan.
      const cancelId = plan.cancel[0];
      const request = cancelId === undefined ? plan.schedule[0] : undefined;
      let scheduledId: string | undefined;
      try {
        if (cancelId !== undefined) await port.cancel(cancelId);
        else if (request) scheduledId = validateAccountId(await port.schedule(request));
        else return retry('verification');
      } catch { return retry('effect'); }
      // Even an acknowledged effect is not evidence of the actual pending
      // state. Do not repeat on missing readback or unknown platform outcome.
      try { current = await observe(accountId); }
      catch { return retry('verification'); }
      if (cancelId !== undefined) {
        if (current.pending.some(row => row.notificationId === cancelId)) return retry('verification');
        cancelled++;
      } else if (request && scheduledId !== undefined) {
        const matches = current.pending.filter(row => row.owner === PAYMENT_REMINDER_NAMESPACE &&
          row.accountId === accountId && row.occurrenceKey === request.occurrenceKey && row.triggerAt === request.triggerAt);
        if (matches.length !== 1 || matches[0].notificationId !== scheduledId) return retry('verification');
        scheduled++;
      } else return retry('verification');
      // current is the freshly verified observation for the next iteration;
      // permission, date, preference revision and capacity may have changed.
    }
  }

  return Object.freeze({
    reconcile(accountId: unknown): Promise<ReminderSchedulerResult> {
      const id = validateAccountId(accountId);
      return enqueue(() => reconcile(id));
    },
    /** Only an explicit user action may call this method. Permission success
     * is separately observed and does not schedule or persist reminders. */
    requestPermission(): Promise<ReminderPermissionResult> {
      return enqueue(async () => {
        try {
          let observed = permission(await port.readPermission());
          if (observed !== 'granted') {
            await port.requestPermission();
            observed = permission(await port.readPermission());
          }
          return Object.freeze({ status: 'observed' as const, permission: observed });
        } catch { return Object.freeze({ status: 'retry-required' as const }); }
      });
    },
  });
}
