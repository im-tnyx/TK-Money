import { validateAccountId } from '../../domain/accounts/account-validation';
import { validateRecordedAt } from '../../domain/ledger/financial-date';
import { validateReminderNotificationRequest, type NotificationPermission, type PendingNotification,
  type ReminderNotificationRequest } from '../../domain/reminders/notification-reconciliation';
import type { PaymentReminderSchedulerPort, ReminderSchedulerObservation } from './payment-reminder-scheduler';

export const PAYMENT_REMINDER_CHANNEL = 'tk-money-payment-reminders-v1';
export const PAYMENT_REMINDER_DATA_KEY = 'tkMoneyPaymentReminderV1';
const TITLE = 'Payment reminder';
const BODY = 'Check your payment schedule in TK Money.';
type Platform = 'android' | 'ios';
type RecordValue = Record<string, unknown>;

type DateTrigger = Readonly<{ type: 'date'; date: number; channelId: string; delivery: 'bestEffort' }>;
type CalendarTrigger = Readonly<{ type: 'calendar'; timezone: 'UTC'; repeats: false;
  year: number; month: number; day: number; hour: number; minute: number; second: number }>;
export type ExpoReminderTrigger = DateTrigger | CalendarTrigger;
export type ExpoReminderInput = Readonly<{
  content: Readonly<{ title: string; body: string; data: Readonly<Record<string, ReminderNotificationRequest>> }>;
  trigger: ExpoReminderTrigger;
}>;

/** SDK 58 API-shaped seam. The later installed package binding maps its typed
 * enum values and methods here. Unknown outputs are validated at runtime.
 * No Expo import, push token, listener, background task or permission on import. */
export type ExpoReminderApi = Readonly<{
  getPermissionsAsync(): Promise<unknown>;
  requestPermissionsAsync(options?: { ios: { allowAlert: true; allowBadge: false; allowSound: false } }): Promise<unknown>;
  getNotificationChannelAsync(id: string): Promise<unknown>;
  setNotificationChannelAsync(id: string, channel: { name: string; importance: number }): Promise<unknown>;
  getAllScheduledNotificationsAsync(): Promise<unknown>;
  getNextTriggerDateAsync(trigger: ExpoReminderTrigger): Promise<unknown>;
  scheduleNotificationAsync(input: ExpoReminderInput): Promise<unknown>;
  cancelScheduledNotificationAsync(id: string): Promise<void>;
}>;
type Context = Omit<ReminderSchedulerObservation, 'pending' | 'permission'>;
export type ReadReminderContext = (accountId: string) => Promise<Context>;

function record(value: unknown): RecordValue {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid native notification record');
  return value as RecordValue;
}
function integer(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new Error('Invalid native notification integer');
  return value;
}
function utcInstant(value: unknown): string {
  const iso = validateRecordedAt(value);
  if (!iso.endsWith('.000Z')) throw new Error('Reminder trigger must use whole seconds');
  return iso;
}
function utcFields(iso: string) {
  return { year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)), day: Number(iso.slice(8, 10)),
    hour: Number(iso.slice(11, 13)), minute: Number(iso.slice(14, 16)), second: Number(iso.slice(17, 19)) };
}

function inputTrigger(platform: Platform, instant: string): ExpoReminderTrigger {
  const iso = utcInstant(instant);
  // SDK 58 iOS DATE input becomes a time-interval request whose pending
  // serialization does not prove its original absolute instant. Use a fully
  // specified UTC calendar trigger on iOS instead.
  return platform === 'android'
    ? { type: 'date', date: Date.parse(iso), channelId: PAYMENT_REMINDER_CHANNEL, delivery: 'bestEffort' }
    : { type: 'calendar', timezone: 'UTC', repeats: false, ...utcFields(iso) };
}

function observedTrigger(platform: Platform, input: unknown): string {
  const row = record(input);
  if (row.repeats !== false) throw new Error('Reminder must be one shot');
  if (platform === 'android') {
    // SDK 58 DateTrigger.toBundle returns value (Unix milliseconds), not the
    // input's date field. Do not use the payload timestamp as evidence.
    if (row.type !== 'date' || row.channelId !== PAYMENT_REMINDER_CHANNEL ||
      (row.delivery !== undefined && row.delivery !== 'bestEffort')) throw new Error('Invalid native date trigger');
    return utcInstant(new Date(integer(row.value, -8640000000000000, 8640000000000000)).toISOString());
  }
  if (row.type !== 'calendar') throw new Error('Invalid native calendar trigger');
  const fields = record(row.dateComponents);
  if ((fields.timeZone !== 'UTC' && fields.timeZone !== 'GMT' && fields.timeZone !== 'Etc/UTC' && fields.timeZone !== 'Etc/GMT') ||
      (fields.calendar !== 'iso8601' && fields.calendar !== 'gregorian')) throw new Error('Unverified native calendar');
  const allowed = ['year', 'month', 'day', 'hour', 'minute', 'second', 'timeZone', 'calendar', 'era', 'nanosecond', 'isLeapMonth', 'isRepeatedDay'];
  if (Object.keys(fields).some(key => !allowed.includes(key)) ||
      (fields.era !== undefined && fields.era !== 1) ||
      (fields.nanosecond !== undefined && fields.nanosecond !== 0) ||
      (fields.isLeapMonth !== undefined && fields.isLeapMonth !== false) ||
      (fields.isRepeatedDay !== undefined && fields.isRepeatedDay !== false)) throw new Error('Unsupported native calendar constraints');
  const year = integer(fields.year, 1, 9999);
  const month = integer(fields.month, 1, 12), day = integer(fields.day, 1, 31);
  const hour = integer(fields.hour, 0, 23), minute = integer(fields.minute, 0, 59), second = integer(fields.second, 0, 59);
  const pad = (value: number) => String(value).padStart(2, '0');
  return utcInstant(String(year).padStart(4, '0') + '-' + pad(month) + '-' + pad(day) + 'T' + pad(hour) + ':' + pad(minute) + ':' + pad(second) + '.000Z');
}

/** Verify owned metadata AND independently observed native trigger.
 * Unmarked requests remain foreign; malformed marked requests fail the
 * entire read rather than being silently reclassified or duplicated. */
export function decodeExpoReminderInventory(platform: Platform, input: unknown): readonly PendingNotification[] {
  if (platform !== 'android' && platform !== 'ios') throw new Error('Unsupported notification platform');
  if (!Array.isArray(input)) throw new Error('Invalid native notification inventory');
  const seen = new Set<string>(), rows: PendingNotification[] = [];
  for (const value of input) {
    const row = record(value), notificationId = validateAccountId(row.identifier);
    if (seen.has(notificationId)) throw new Error('Duplicate native notification identity');
    seen.add(notificationId);
    const content = record(row.content);
    const data = content.data === null || content.data === undefined ? {} : record(content.data);
    if (!Object.hasOwn(data, PAYMENT_REMINDER_DATA_KEY)) {
      rows.push(Object.freeze({ owner: 'other', notificationId }));
      continue;
    }
    const request = validateReminderNotificationRequest(data[PAYMENT_REMINDER_DATA_KEY]);
    if (observedTrigger(platform, row.trigger) !== request.triggerAt) throw new Error('Native reminder trigger mismatch');
    rows.push(Object.freeze({ ...request, notificationId }));
  }
  return Object.freeze(rows);
}

function decodePermission(platform: Platform, input: unknown): { permission: NotificationPermission; canAskAgain: boolean } {
  const row = record(input);
  if (typeof row.canAskAgain !== 'boolean') throw new Error('Invalid permission state');
  if (platform === 'ios') {
    // SDK 58 IosAuthorizationStatus: NOT_DETERMINED=0, DENIED=1,
    // AUTHORIZED=2, PROVISIONAL=3, EPHEMERAL=4 (App Clips out of scope).
    const status = integer(record(row.ios).status, 0, 4);
    return { permission: status === 0 ? 'undetermined' : status === 2 || status === 3 ? 'granted' : 'denied',
      canAskAgain: row.canAskAgain };
  }
  const status = row.status;
  if ((status !== 'granted' && status !== 'denied' && status !== 'undetermined') ||
      typeof row.granted !== 'boolean' || row.granted !== (status === 'granted')) throw new Error('Invalid permission state');
  return { permission: status, canAskAgain: row.canAskAgain };
}

async function channelState(api: ExpoReminderApi): Promise<'missing' | 'blocked' | 'enabled'> {
  const raw = await api.getNotificationChannelAsync(PAYMENT_REMINDER_CHANNEL);
  if (raw === null) return 'missing';
  const row = record(raw);
  if (row.id !== PAYMENT_REMINDER_CHANNEL) throw new Error('Unexpected reminder channel');
  // SDK 58 AndroidImportance NONE=2, MIN=3, LOW=4, DEFAULT=5, HIGH=6, MAX=7.
  // UNKNOWN/UNSPECIFIED are not positive evidence.
  const importance = integer(row.importance, 2, 7);
  return importance === 2 ? 'blocked' : 'enabled';
}

/** One injected native port, owned exclusively by the serialized scheduler.
 * No side effects at construction. Context must come from the verified account
 * owner; the native package and device acceptance remain separate gates. */
export function createExpoPaymentReminderPort(api: ExpoReminderApi, platform: Platform,
  readContext: ReadReminderContext, readNow: () => string): PaymentReminderSchedulerPort {
  if (platform !== 'android' && platform !== 'ios') throw new Error('Unsupported notification platform');
  const inventory = async () => decodeExpoReminderInventory(platform, await api.getAllScheduledNotificationsAsync());
  async function readPermission(): Promise<NotificationPermission> {
    const state = decodePermission(platform, await api.getPermissionsAsync());
    if (platform === 'ios' || state.permission !== 'granted') return state.permission;
    const channel = await channelState(api);
    return channel === 'enabled' ? 'granted' : channel === 'blocked' ? 'denied' : 'undetermined';
  }
  return Object.freeze({
    async observe(accountId: string) {
      const id = validateAccountId(accountId);
      const pending = await inventory(), permission = await readPermission();
      const context = await readContext(id);
      if (context.preference.accountId !== id) throw new Error('Unexpected reminder context');
      return { ...context, pending, permission };
    },
    readPermission,
    async requestPermission() {
      // Explicit user action only. Create the Android channel before asking;
      // never override an existing user-selected channel or blocked settings.
      if (platform === 'android') {
        const channel = await channelState(api);
        if (channel === 'blocked') return;
        if (channel === 'missing') await api.setNotificationChannelAsync(PAYMENT_REMINDER_CHANNEL,
          { name: 'Payment reminders', importance: 5 });
      }
      const state = decodePermission(platform, await api.getPermissionsAsync());
      if (state.permission !== 'granted' && state.canAskAgain) {
        if (platform === 'ios') await api.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: false } });
        else await api.requestPermissionsAsync();
      }
    },
    async schedule(input: ReminderNotificationRequest): Promise<string> {
      const request = validateReminderNotificationRequest(input);
      const trigger = inputTrigger(platform, request.triggerAt);
      if (request.triggerAt <= validateRecordedAt(readNow()) || await readPermission() !== 'granted') throw new Error('Reminder scheduling unavailable');
      const observed = await inventory();
      const existing = observed.filter(row => row.owner !== 'other' && row.occurrenceKey === request.occurrenceKey);
      if (existing.length) {
        const row = existing[0];
        if (existing.length === 1 && row.owner !== 'other' && row.triggerAt === request.triggerAt) return row.notificationId;
        throw new Error('Reminder occurrence requires reconciliation');
      }
      if (await api.getNextTriggerDateAsync(trigger) !== Date.parse(request.triggerAt) ||
          request.triggerAt <= validateRecordedAt(readNow())) throw new Error('Native trigger verification failed');
      return validateAccountId(await api.scheduleNotificationAsync({
        content: { title: TITLE, body: BODY, data: { [PAYMENT_REMINDER_DATA_KEY]: request } }, trigger,
      }));
    },
    async cancel(notificationId: string) {
      const id = validateAccountId(notificationId);
      const row = (await inventory()).find(item => item.notificationId === id);
      if (!row) return;
      if (row.owner === 'other') throw new Error('Foreign notification cancellation refused');
      await api.cancelScheduledNotificationAsync(id);
    },
  });
}
