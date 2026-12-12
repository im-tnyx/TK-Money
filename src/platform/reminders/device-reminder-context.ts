import { validateAccountId } from '../../domain/accounts/account-validation';
import { validateEffectiveDate, validateRecordedAt } from '../../domain/ledger/financial-date';
import { MAX_REMINDER_MONTHS, MAX_REMINDER_RULES, type ReminderCivilTime } from '../../domain/reminders/payment-reminder';
import { validateReminderPreferences, type ReminderPreferences } from '../../domain/reminders/payment-reminder-preferences';
import type { ReadReminderContext } from './expo-payment-reminder-port';

const MINUTE_MS = 60_000;
// Supported device offsets are whole minutes within the modern civil range.
const MAX_OFFSET_MINUTES = 14 * 60;
const MAX_CACHED_TIMES = MAX_REMINDER_MONTHS * MAX_REMINDER_RULES;

export type DeviceReminderClock = Readonly<{
  now: string; after: ReminderCivilTime; firstDueMonth: string; monthCount: number;
  resolveTrigger(candidate: ReminderCivilTime): string | null;
}>;

function deviceZone(): string {
  const zone = new Intl.DateTimeFormat('en-US').resolvedOptions().timeZone;
  if (typeof zone !== 'string' || !zone.trim()) throw new Error('Device timezone unavailable');
  return zone;
}

function assertZone(expected: string): void {
  if (deviceZone() !== expected) throw new Error('Device timezone changed');
}
function offsetMinutes(instant: Date): number {
  const offset = instant.getTimezoneOffset();
  if (!Number.isInteger(offset) || Math.abs(offset) > MAX_OFFSET_MINUTES) throw new Error('Unsupported device timezone offset');
  return offset;
}
const pad = (value: number) => String(value).padStart(2, '0');
function localDate(instant: Date): string {
  return validateEffectiveDate(String(instant.getFullYear()).padStart(4, '0') + '-' +
    pad(instant.getMonth() + 1) + '-' + pad(instant.getDate()));
}
function localMinutes(instant: Date): number {
  return instant.getHours() * 60 + instant.getMinutes();
}
function requireHorizon(value: unknown): number {
  // Always consider at least the next due month: its lead reminders may
  // fall in this month. Capacity remains the scheduler owner's concern.
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 2 || value > MAX_REMINDER_MONTHS) {
    throw new RangeError('Invalid device reminder horizon');
  }
  return value;
}
function requireMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= 1440) throw new RangeError('Invalid reminder minute');
  return value;
}

/** Explicit clock observation, not a timer. Date supplies device-local
 * timezone rules; Intl supplies its identity. Capture both from the same
 * device context and reject a detected zone change rather than execute a
 * stale plan. No account timezone, issuer date, network or persisted cache.
 *
 * For a civil minute, enumerate all possible whole-minute UTC offsets
 * within +/-14 hours, verify actual offset and exact local round trip.
 * Unlike Date's default local constructor, this never silently advances a
 * nonexistent time or chooses one occurrence of a repeated time. Zero or
 * multiple exact matches are unresolved. Historical sub-minute offsets and
 * out-of-range offsets are not supported; fail closed on detected anomalies.
 * Work and memoization are bounded by the existing monthly planner limits. */
export function captureDeviceReminderClock(nowInput: unknown, horizon: unknown): DeviceReminderClock {
  const now = validateRecordedAt(nowInput);
  const monthCount = requireHorizon(horizon);
  const zone = deviceZone();
  const instant = new Date(now);
  const date = localDate(instant);
  const minutes = localMinutes(instant);
  const localAsUtc = Date.parse(date + 'T' + pad(instant.getHours()) + ':' + pad(instant.getMinutes()) +
    ':' + pad(instant.getSeconds()) + '.' + String(instant.getMilliseconds()).padStart(3, '0') + 'Z');
  if (localAsUtc + offsetMinutes(instant) * MINUTE_MS !== instant.getTime()) throw new Error('Unverified device civil clock');
  const firstDueMonth = date.slice(0, 7);
  const [year, month] = firstDueMonth.split('-').map(Number);
  if ((year - 1) * 12 + month - 1 + monthCount - 1 >= 9999 * 12) throw new RangeError('Reminder horizon exceeds calendar');
  assertZone(zone);
  const cache = new Map<string, string | null>();

  function resolveTrigger(candidate: ReminderCivilTime): string | null {
    assertZone(zone);
    const date = validateEffectiveDate(candidate.date);
    const minutes = requireMinutes(candidate.minutes);
    const key = date + ':' + minutes;
    if (cache.has(key)) return cache.get(key)!;
    const civil = Date.parse(date + 'T' + pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60) + ':00.000Z');
    let resolved: string | null = null, matches = 0;
    for (let offset = -MAX_OFFSET_MINUTES; offset <= MAX_OFFSET_MINUTES; offset++) {
      const candidateInstant = new Date(civil + offset * MINUTE_MS);
      if (offsetMinutes(candidateInstant) !== offset) continue;
      // The round trip is independent of the requested offset calculation.
      if (candidateInstant.getFullYear() !== Number(date.slice(0, 4)) ||
          candidateInstant.getMonth() + 1 !== Number(date.slice(5, 7)) ||
          candidateInstant.getDate() !== Number(date.slice(8, 10)) ||
          localMinutes(candidateInstant) !== minutes ||
          candidateInstant.getSeconds() !== 0 || candidateInstant.getMilliseconds() !== 0) continue;
      matches++;
      if (matches > 1) { resolved = null; break; }
      resolved = validateRecordedAt(candidateInstant.toISOString());
    }
    assertZone(zone);
    if (cache.size < MAX_CACHED_TIMES) cache.set(key, resolved);
    return resolved;
  }

  return Object.freeze({ now, after: Object.freeze({ date, minutes }), firstDueMonth, monthCount, resolveTrigger });
}

/** Read only at explicit observation time; owner may inject a deterministic
 * clock for tests. Never schedule, write preferences or request permission. */
export function readDeviceReminderNow(): string {
  return validateRecordedAt(new Date().toISOString());
}

/** Composition seam for the existing Expo port. Read directly through the
 * verified same-owner repository, never re-enter application service
 * admission. Each observation captures a fresh clock/timezone context,
 * allowing reconciliation to replace old UTC triggers after a zone change.
 * The integrating owner must invoke reconciliation at approved lifecycle
 * points (including resume); this module has no listener/background task. */
export function createDeviceReminderContextReader(readPreferences: (accountId: string) => Promise<ReminderPreferences>,
  monthCount: number, readNow: () => string = readDeviceReminderNow): ReadReminderContext {
  const horizon = requireHorizon(monthCount);
  return async accountId => {
    const id = validateAccountId(accountId);
    const preference = validateReminderPreferences(await readPreferences(id));
    if (preference.accountId !== id) throw new Error('Unexpected reminder preference');
    const clock = captureDeviceReminderClock(readNow(), horizon);
    return Object.freeze({ preference, ...clock });
  };
}
