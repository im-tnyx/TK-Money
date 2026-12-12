import { requireAccountFields, validateAccountId } from '../accounts/account-validation';
import { validateEffectiveDate } from '../ledger/financial-date';

/** Initial supported choices match the existing reminder editor. */
export const REMINDER_DAY_CHOICES = Object.freeze([0, 1, 3, 7, 15] as const);
export const REMINDER_TIME_CHOICES = Object.freeze([480, 540, 600, 720, 1080, 1260] as const);
export const MAX_REMINDER_RULES = REMINDER_DAY_CHOICES.length * REMINDER_TIME_CHOICES.length;
export const MAX_REMINDER_MONTHS = 12;

export type PaymentReminderRule = Readonly<{ days: number; minutes: number }>;
export type ReminderCivilTime = Readonly<{ date: string; minutes: number }>;
export type PaymentReminderCandidate = Readonly<{
  key: string; accountId: string; preferredDueDate: string; date: string; minutes: number; days: number;
}>;

function integerInRange(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new RangeError('Invalid reminder integer');
  }
  return value === 0 ? 0 : value;
}

/** An explicit empty rule list disables reminders; never replace it with defaults. */
export function validateReminderRules(input: unknown): readonly PaymentReminderRule[] {
  if (!Array.isArray(input) || input.length > MAX_REMINDER_RULES) throw new TypeError('Invalid reminder rules');
  const seen = new Set<string>();
  const rules: PaymentReminderRule[] = [];
  for (const value of input) {
    const raw = requireAccountFields(value, ['days', 'minutes']);
    const days = integerInRange(raw.days, 0, 15);
    const minutes = integerInRange(raw.minutes, 0, 1439);
    if (!REMINDER_DAY_CHOICES.some(choice => choice === days) ||
        !REMINDER_TIME_CHOICES.some(choice => choice === minutes)) throw new RangeError('Unsupported reminder choice');
    const key = days + ':' + minutes;
    if (seen.has(key)) throw new Error('Duplicate reminder rule');
    seen.add(key);
    rules.push(Object.freeze({ days, minutes }));
  }
  // Within one due month, earlier reminder dates come first.
  return Object.freeze(rules.sort((a, b) => b.days - a.days || a.minutes - b.minutes));
}

export const DEFAULT_REMINDER_RULES = validateReminderRules([
  { days: 7, minutes: 540 }, { days: 0, minutes: 540 },
]);

function validateMonth(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}$/.test(value)) throw new TypeError('Invalid reminder month');
  validateEffectiveDate(value + '-01');
  return value;
}

function monthLength(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function shiftMonth(month: string, offset: number): string {
  const [year, number] = month.split('-').map(Number);
  const index = (year - 1) * 12 + number - 1 + offset;
  if (index < 0 || index >= 9999 * 12) throw new RangeError('Reminder date outside supported years');
  return String(Math.floor(index / 12) + 1).padStart(4, '0') + '-' + String(index % 12 + 1).padStart(2, '0');
}

function civilDate(month: string, day: number): string {
  return validateEffectiveDate(month + '-' + String(day).padStart(2, '0'));
}

/** A monthly preference, not a verified issuer statement or actual payable date.
 * For short months, use the last calendar day without drifting next month. */
export function resolvePreferredDueDate(monthInput: unknown, dueDayInput: unknown): string {
  const month = validateMonth(monthInput);
  const dueDay = integerInRange(dueDayInput, 1, 31);
  const [year, number] = month.split('-').map(Number);
  return civilDate(month, Math.min(dueDay, monthLength(year, number)));
}

function subtractDays(date: string, days: number): string {
  const month = date.slice(0, 7);
  const day = Number(date.slice(8, 10));
  if (days < day) return civilDate(month, day - days);
  // The supported offset is at most 15 days, so one prior month suffices.
  const previous = shiftMonth(month, -1);
  const [year, number] = previous.split('-').map(Number);
  return civilDate(previous, monthLength(year, number) + day - days);
}

function validateCivilTime(input: unknown): ReminderCivilTime {
  const raw = requireAccountFields(input, ['date', 'minutes']);
  return { date: validateEffectiveDate(raw.date), minutes: integerInRange(raw.minutes, 0, 1439) };
}

/** Deterministic civil-time candidates only. Caller chooses the due-month horizon
 * (including a future due month when its reminder falls in the preceding month).
 * Never reads a clock, resolves a timezone, schedules OS work or posts money.
 * Every occurrence is strictly after the supplied civil-minute cutoff. */
export function planMonthlyReminders(input: unknown): readonly PaymentReminderCandidate[] {
  const raw = requireAccountFields(input, ['accountId', 'dueDay', 'rules', 'firstDueMonth', 'monthCount', 'after']);
  const accountId = validateAccountId(raw.accountId);
  const dueDay = integerInRange(raw.dueDay, 1, 31);
  const rules = validateReminderRules(raw.rules);
  const firstDueMonth = validateMonth(raw.firstDueMonth);
  const monthCount = integerInRange(raw.monthCount, 1, MAX_REMINDER_MONTHS);
  const after = validateCivilTime(raw.after);
  shiftMonth(firstDueMonth, monthCount - 1); // Validate the entire horizon, even for an empty list.
  const candidates: PaymentReminderCandidate[] = [];
  for (let index = 0; index < monthCount; index++) {
    const preferredDueDate = resolvePreferredDueDate(shiftMonth(firstDueMonth, index), dueDay);
    for (const rule of rules) {
      const date = subtractDays(preferredDueDate, rule.days);
      if (date < after.date || (date === after.date && rule.minutes <= after.minutes)) continue;
      candidates.push(Object.freeze({
        key: JSON.stringify(['payment-reminder-v1', accountId, preferredDueDate, rule.days, rule.minutes]),
        accountId, preferredDueDate, date, minutes: rule.minutes, days: rule.days,
      }));
    }
  }
  // The month horizon and offsets are bounded, but make ordering explicit.
  return Object.freeze(candidates.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.minutes - b.minutes));
}
