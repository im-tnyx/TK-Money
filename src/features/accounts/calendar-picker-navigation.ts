import { accountFormTokens } from '../../shared/theme/tokens';
import { CALENDAR_MONTHS, moveCalendarMonth, type CalendarDatePicker, type CalendarMode, type CalendarPart, type CalendarStep } from './calendar-date-draft';

/** Shared transient calendar coordinates, independent of the owning editor or read surface. */
export type CalendarNavigationState = Pick<CalendarDatePicker, 'year' | 'month' | 'mode' | 'revision' | 'yearPageStart'>;

const { yearPageSize } = accountFormTokens.date;
const minYear = 1;
const maxYear = 9999;

export type CalendarNavigationIntent =
  | { type: 'mode'; mode: CalendarMode }
  | { type: 'step'; part: CalendarPart; step: CalendarStep }
  | { type: 'choose'; part: CalendarPart; value: number };

export function calendarYearPageStart(year: number): number {
  return Math.floor((year - minYear) / yearPageSize) * yearPageSize + minYear;
}

export function calendarPagePart(mode: CalendarMode): CalendarPart {
  return mode === 'date' ? 'month' : 'year';
}

/** Monotonic presentation page identity; choosing a date/period retains the
 * existing navigation contract and never commits a financial draft here. */
export function calendarPageIndex(picker: CalendarNavigationState): number {
  if (picker.mode === 'year') return (picker.yearPageStart - minYear) / yearPageSize;
  if (picker.mode === 'month') return picker.year - minYear;
  return (picker.year - minYear) * 12 + picker.month - 1;
}

/** Header motion follows value changes, not every grid page. A Date-mode
 * year occupies all twelve months; a selected value independent of paging
 * has no animated span (Year mode, or Month label in Month mode). */
export function calendarHeaderPageSpan(picker: CalendarNavigationState, part: CalendarPart): readonly [number, number] | null {
  if (picker.mode === 'year' || (picker.mode === 'month' && part === 'month')) return null;
  const page = calendarPageIndex(picker);
  if (picker.mode === 'date' && part === 'year') {
    const first = page - (picker.month - 1);
    return [first, first + 11];
  }
  return [page, page];
}

export function calendarYearPageYears(start: number): number[] {
  if (!Number.isInteger(start) || start < minYear || start > maxYear || calendarYearPageStart(start) !== start) return [];
  return Array.from({ length: Math.min(yearPageSize, maxYear - start + 1) }, (_, index) => start + index);
}

export function calendarYearRange(start: number): string {
  const years = calendarYearPageYears(start);
  return years.length ? String(years[0]).padStart(4, '0') + ' – ' + String(years[years.length - 1]).padStart(4, '0') : '';
}

export function calendarPeriodChoices(picker: CalendarNavigationState) {
  if (picker.mode === 'date') return [];
  const part = picker.mode;
  const values = part === 'month' ? Array.from({ length: 12 }, (_, index) => index + 1) : calendarYearPageYears(picker.yearPageStart);
  return values.map(value => {
    const full = part === 'month' ? CALENDAR_MONTHS[value - 1]! : String(value).padStart(4, '0');
    return { day: value, label: part === 'month' ? full.slice(0, 3) : full, accessibilityLabel: full, selected: picker[part] === value };
  });
}

/** All accepted navigation changes advance the transient origin. Only a day
 * selection in Date mode may update the actual civil-date draft.
 */
export function navigateCalendarPicker<T extends CalendarNavigationState>(picker: T, intent: CalendarNavigationIntent): T | null {
  const next = (patch: Partial<CalendarNavigationState>): T => ({ ...picker, ...patch, revision: picker.revision + 1 });
  if (intent.type === 'mode') {
    if ((intent.mode !== 'date' && intent.mode !== 'month' && intent.mode !== 'year') || intent.mode === picker.mode) return null;
    return next({ mode: intent.mode, yearPageStart: calendarYearPageStart(picker.year) });
  }
  if (intent.type === 'choose') {
    if (picker.mode !== intent.part || !Number.isInteger(intent.value) || picker[intent.part] === intent.value) return null;
    if (intent.part === 'month') return intent.value >= 1 && intent.value <= 12 ? next({ month: intent.value }) : null;
    if (intent.part !== 'year' || !calendarYearPageYears(picker.yearPageStart).includes(intent.value)) return null;
    return next({ year: intent.value });
  }
  if (intent.type !== 'step' || (intent.step !== -1 && intent.step !== 1)) return null;
  if (picker.mode === 'year') {
    if (intent.part !== 'year') return null;
    const start = picker.yearPageStart + intent.step * yearPageSize;
    return calendarYearPageYears(start).length ? next({ yearPageStart: start }) : null;
  }
  const target = moveCalendarMonth(picker, intent.part, intent.step);
  return target ? next({ ...target, yearPageStart: calendarYearPageStart(target.year) }) : null;
}
