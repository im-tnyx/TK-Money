/** Local civil dates for transient UI drafts. No UTC conversion or financial schedule. */
export const CALENDAR_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;
export type CalendarMonth = Readonly<{ year: number; month: number }>;
export type CalendarDateParts = CalendarMonth & Readonly<{ day: number }>;
export type CalendarAccountGroup = 'loan' | 'investment';
export type LoanDateField = 'startDate' | 'firstEmiDate';
export type CalendarMode = 'date' | 'month' | 'year';
export type CalendarDatePicker = CalendarMonth & Readonly<{ key: number; group: CalendarAccountGroup; loanField?: LoanDateField; mode: CalendarMode; revision: number; yearPageStart: number }>;
export type CalendarPart = 'month' | 'year';
export type CalendarStep = -1 | 1;

function validMonth(year: number, month: number): boolean {
  return Number.isInteger(year) && year >= 1 && year <= 9999 &&
    Number.isInteger(month) && month >= 1 && month <= 12;
}

/** Compact English calendar header labels; full civil-date formatting remains unchanged. */
export function formatCalendarNavigationLabel(current: CalendarMonth, part: CalendarPart): { label: string; accessibilityLabel: string } {
  if (!validMonth(current.year, current.month)) return { label: '', accessibilityLabel: '' };
  const full = part === 'month' ? CALENDAR_MONTHS[current.month - 1]! : String(current.year).padStart(4, '0');
  return { label: part === 'month' ? full.slice(0, 3) : full, accessibilityLabel: full };
}

export function daysInCalendarMonth(year: number, month: number): number {
  if (!validMonth(year, month)) return 0;
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function encodeCalendarDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(day) || day < 1 || day > daysInCalendarMonth(year, month)) return null;
  return String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-' + String(day).padStart(2, '0');
}

export function parseCalendarDate(value: string): CalendarDateParts | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year = 0, month = 0, day = 0] = value.split('-').map(Number);
  return encodeCalendarDate(year, month, day) === value ? { year, month, day } : null;
}

export function localCalendarToday(now: Date): string | null {
  return encodeCalendarDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatCalendarDateDisplay(value: string): { day: string; suffix: string } {
  const date = parseCalendarDate(value);
  return date ? { day: String(date.day).padStart(2, '0'), suffix: CALENDAR_MONTHS[date.month - 1] + ' ' + String(date.year).padStart(4, '0') } : { day: '', suffix: '' };
}

export function formatCalendarDate(value: string): string {
  const { day, suffix } = formatCalendarDateDisplay(value);
  return day ? day + ' ' + suffix : '';
}

export function moveCalendarMonth(current: CalendarMonth, part: CalendarPart, step: CalendarStep): CalendarMonth | null {
  if (!validMonth(current.year, current.month) || (step !== -1 && step !== 1)) return null;
  if (part === 'year') {
    const year = current.year + step;
    return validMonth(year, current.month) ? { year, month: current.month } : null;
  }
  if (part !== 'month') return null;
  const index = current.month - 1 + step;
  const year = current.year + Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12 + 1;
  return validMonth(year, month) ? { year, month } : null;
}
