import { requireAccountFields, validateAccountId } from '../accounts/account-validation';
import { validateEffectiveDate, validateRecordedAt } from '../ledger/financial-date';
import { MAX_REMINDER_MONTHS, MAX_REMINDER_RULES, planMonthlyReminders, validateReminderRules,
  type PaymentReminderCandidate, type PaymentReminderRule } from './payment-reminder';

export const PAYMENT_REMINDER_NAMESPACE = 'payment-reminder-v1' as const;
export type NotificationPermission = 'granted' | 'denied' | 'undetermined';
export type ReminderSchedulePreference = Readonly<{
  accountId: string; dueDay: number; revision: number; rules: readonly PaymentReminderRule[] | null;
}>;
export type ReminderNotificationRequest = Readonly<{
  owner: typeof PAYMENT_REMINDER_NAMESPACE; accountId: string; occurrenceKey: string; triggerAt: string;
}>;
/** Normalized inventory from a trusted adapter. Unknown ownership must never
 * be classified as owned. Native metadata/trigger verification is external. */
export type PendingNotification = Readonly<{ owner: 'other'; notificationId: string }> |
  Readonly<ReminderNotificationRequest & { notificationId: string }>;
export type ResolveReminderTrigger = (candidate: PaymentReminderCandidate) => string | null;
export type ReminderReconciliationPlan = Readonly<{
  accountId: string; preferenceRevision: number; permission: NotificationPermission;
  retain: readonly string[]; cancel: readonly string[]; schedule: readonly ReminderNotificationRequest[];
  deferred: number; unresolved: number; expired: number;
}>;

function integer(value: unknown, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new RangeError('Invalid notification plan integer');
  }
  return value === 0 ? 0 : value;
}

function preference(input: unknown): ReminderSchedulePreference {
  const raw = requireAccountFields(input, ['accountId', 'dueDay', 'revision', 'rules']);
  const accountId = validateAccountId(raw.accountId);
  const dueDay = integer(raw.dueDay, 1, 31);
  const revision = integer(raw.revision, 0, Number.MAX_SAFE_INTEGER);
  if ((revision === 0) !== (raw.rules === null)) throw new Error('Inconsistent reminder preference revision');
  return Object.freeze({ accountId, dueDay, revision, rules: raw.rules === null ? null : validateReminderRules(raw.rules) });
}

function validateOccurrenceKey(value: unknown, accountId: string): string {
  if (typeof value !== 'string') throw new Error('Invalid reminder occurrence');
  const parts: unknown = JSON.parse(value);
  if (!Array.isArray(parts) || parts.length !== 5 || parts[0] !== PAYMENT_REMINDER_NAMESPACE || parts[1] !== accountId) {
    throw new Error('Invalid reminder occurrence ownership');
  }
  const date = validateEffectiveDate(parts[2]);
  const [rule] = validateReminderRules([{ days: parts[3], minutes: parts[4] }]);
  if (value !== JSON.stringify([PAYMENT_REMINDER_NAMESPACE, accountId, date, rule.days, rule.minutes])) {
    throw new Error('Noncanonical reminder occurrence');
  }
  return value;
}

/** Shared exact request admission for the planner and native boundary. */
export function validateReminderNotificationRequest(input: unknown): ReminderNotificationRequest {
  const raw = requireAccountFields(input, ['owner', 'accountId', 'occurrenceKey', 'triggerAt']);
  if (raw.owner !== PAYMENT_REMINDER_NAMESPACE) throw new Error('Invalid reminder request owner');
  const accountId = validateAccountId(raw.accountId);
  return Object.freeze({ owner: PAYMENT_REMINDER_NAMESPACE, accountId,
    occurrenceKey: validateOccurrenceKey(raw.occurrenceKey, accountId), triggerAt: validateRecordedAt(raw.triggerAt) });
}

function inventory(input: unknown): readonly PendingNotification[] {
  if (!Array.isArray(input)) throw new Error('Invalid notification inventory');
  const ids = new Set<string>();
  const rows: PendingNotification[] = [];
  for (const row of input) {
    if (row === null || typeof row !== 'object') throw new Error('Invalid notification inventory row');
    const owner: unknown = row.owner;
    if (owner !== 'other' && owner !== PAYMENT_REMINDER_NAMESPACE) throw new Error('Unknown notification ownership');
    const raw = requireAccountFields(row, owner === 'other' ? ['owner', 'notificationId'] :
      ['owner', 'notificationId', 'accountId', 'occurrenceKey', 'triggerAt']);
    const notificationId = validateAccountId(raw.notificationId);
    if (ids.has(notificationId)) throw new Error('Duplicate notification identity');
    ids.add(notificationId);
    if (owner === 'other') rows.push(Object.freeze({ owner, notificationId }));
    else {
      const request = validateReminderNotificationRequest({ owner, accountId: raw.accountId,
        occurrenceKey: raw.occurrenceKey, triggerAt: raw.triggerAt });
      rows.push(Object.freeze({ ...request, notificationId }));
    }
  }
  return rows.sort((a, b) => compare(a.notificationId, b.notificationId));
}
function compare(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

/** Pure desired-vs-observed reconciliation. No permission prompts or native
 * effects. Only an authoritative permission result may be supplied; failure to
 * read permission/inventory is not a denial or an empty inventory.
 * capacity is the caller's allocated total pending slots for THIS account,
 * after device-wide limits and other notifications are accounted for.
 * resolveTrigger must verify local-time round trips and explicitly resolve
 * or reject DST gaps/ambiguities. null means unresolved, not midnight/now.
 * A future serialized adapter must refresh preference revision, permission,
 * time and actual inventory before effects, cancel before adding, and inspect
 * again after any uncertain response. Never blindly replay this plan. */
export function planReminderReconciliation(input: unknown, resolveTrigger: ResolveReminderTrigger): ReminderReconciliationPlan {
  const raw = requireAccountFields(input, ['preference', 'permission', 'firstDueMonth', 'monthCount', 'after', 'now', 'capacity', 'pending']);
  const target = preference(raw.preference);
  const permission = raw.permission;
  if (permission !== 'granted' && permission !== 'denied' && permission !== 'undetermined') throw new Error('Invalid notification permission');
  const now = validateRecordedAt(raw.now);
  const capacity = integer(raw.capacity, 0, MAX_REMINDER_MONTHS * MAX_REMINDER_RULES);
  const pending = inventory(raw.pending);
  const candidates = planMonthlyReminders({ accountId: target.accountId, dueDay: target.dueDay,
    rules: permission === 'granted' ? target.rules ?? [] : [], firstDueMonth: raw.firstDueMonth,
    monthCount: raw.monthCount, after: raw.after });
  const desired: ReminderNotificationRequest[] = [];
  let unresolved = 0, expired = 0;
  for (const candidate of candidates) {
    const resolved = resolveTrigger(candidate);
    if (resolved === null) { unresolved++; continue; }
    const triggerAt = validateRecordedAt(resolved);
    if (triggerAt <= now) { expired++; continue; }
    desired.push(Object.freeze({ owner: PAYMENT_REMINDER_NAMESPACE, accountId: target.accountId,
      occurrenceKey: candidate.key, triggerAt }));
  }
  desired.sort((a, b) => compare(a.triggerAt, b.triggerAt) || compare(a.occurrenceKey, b.occurrenceKey));
  const selected = desired.slice(0, capacity);
  const wanted = new Map(selected.map(row => [row.occurrenceKey, row]));
  const retainedKeys = new Set<string>(), retain: string[] = [], cancel: string[] = [];
  for (const row of pending) {
    if (row.owner !== PAYMENT_REMINDER_NAMESPACE || row.accountId !== target.accountId) continue;
    const expected = wanted.get(row.occurrenceKey);
    if (expected && expected.triggerAt === row.triggerAt && !retainedKeys.has(row.occurrenceKey)) {
      retainedKeys.add(row.occurrenceKey);
      retain.push(row.notificationId);
    } else cancel.push(row.notificationId);
  }
  return Object.freeze({ accountId: target.accountId, preferenceRevision: target.revision, permission,
    retain: Object.freeze(retain), cancel: Object.freeze(cancel),
    schedule: Object.freeze(selected.filter(row => !retainedKeys.has(row.occurrenceKey))),
    deferred: desired.length - selected.length, unresolved, expired });
}
