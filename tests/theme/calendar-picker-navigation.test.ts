import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createAccountSetupSession, updateAccountSetup } from '../../src/features/accounts/account-setup-session';
import { calendarHeaderPageSpan, calendarPageIndex, calendarPagePart, calendarPeriodChoices, calendarYearPageStart, calendarYearPageYears, calendarYearRange, navigateCalendarPicker, type CalendarNavigationIntent } from '../../src/features/accounts/calendar-picker-navigation';
import type { CalendarDatePicker } from '../../src/features/accounts/calendar-date-draft';

const picker: CalendarDatePicker = { key: 1, group: 'loan', year: 2028, month: 1, mode: 'date', revision: 0, yearPageStart: calendarYearPageStart(2028) };

test('period pages preserve browsing year and month until a choice is made', () => {
  assert.equal(calendarPagePart('date'), 'month');
  assert.equal(calendarPagePart('month'), 'year');
  assert.equal(calendarPagePart('year'), 'year');
  const years = navigateCalendarPicker(picker, { type: 'mode', mode: 'year' })!;
  assert.equal(years.revision, 1);
  assert.equal(calendarYearRange(years.yearPageStart), '2017 – 2028');
  assert.deepEqual(calendarPeriodChoices(years).map(choice => choice.day), calendarYearPageYears(2017));
  assert.equal(calendarPeriodChoices(years).filter(choice => choice.selected)[0]?.day, 2028);
  const page = navigateCalendarPicker(years, { type: 'step', part: 'year', step: -1 })!;
  assert.equal(page.yearPageStart, 2005);
  assert.equal(page.year, 2028);
  assert.equal(page.month, 1);
  assert.equal(calendarPeriodChoices(page).some(choice => choice.selected), false);
  assert.equal(navigateCalendarPicker(page, { type: 'choose', part: 'year', value: 2028 }), null);
  assert.equal(navigateCalendarPicker(page, { type: 'step', part: 'month', step: 1 }), null);
  const selected = navigateCalendarPicker(page, { type: 'choose', part: 'year', value: 2012 })!;
  assert.equal(selected.year, 2012);
  assert.equal(selected.mode, 'year');
  const months = navigateCalendarPicker(selected, { type: 'mode', mode: 'month' })!;
  assert.equal(calendarPeriodChoices(months).length, 12);
  assert.equal(calendarPeriodChoices(months)[0]?.accessibilityLabel, 'January');
  const nextYear = navigateCalendarPicker(months, { type: 'step', part: 'year', step: 1 })!;
  assert.equal(nextYear.year, 2013);
  const feb = navigateCalendarPicker(nextYear, { type: 'choose', part: 'month', value: 2 })!;
  assert.equal(feb.month, 2);
  assert.equal(feb.mode, 'month');
  assert.equal(navigateCalendarPicker(feb, { type: 'choose', part: 'month', value: 13 }), null);
  const dates = navigateCalendarPicker(feb, { type: 'mode', mode: 'date' })!;
  assert.equal(dates.mode, 'date');
  assert.equal(dates.month, 2);
  assert.equal(dates.year, 2013);
  assert.equal(dates.revision, 7);
});

test('year pages cover civil date bounds without invalid or duplicate years', () => {
  const all = Array.from({ length: Math.ceil(9999 / 12) }, (_, index) => calendarYearPageYears(index * 12 + 1)).flat();
  assert.equal(all.length, 9999);
  assert.equal(new Set(all).size, 9999);
  assert.equal(all[0], 1);
  assert.equal(all.at(-1), 9999);
  assert.deepEqual(calendarYearPageYears(9997), [9997, 9998, 9999]);
  assert.equal(calendarYearRange(1), '0001 – 0012');
  assert.deepEqual(calendarYearPageYears(0), []);
  assert.deepEqual(calendarYearPageYears(9999), []);
  const first = { ...picker, mode: 'year' as const, year: 1, yearPageStart: 1 };
  const last = { ...picker, mode: 'year' as const, year: 9999, yearPageStart: 9997 };
  assert.equal(navigateCalendarPicker(first, { type: 'step', part: 'year', step: -1 }), null);
  assert.equal(navigateCalendarPicker(last, { type: 'step', part: 'year', step: 1 }), null);
});

test('both civil date forms keep drafts untouched until a current Date-mode choice', () => {
  const prefs = defaultCurrencyPreferences();
  for (const group of ['loan', 'investment'] as const) {
    let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group, today: '2028-01-31' }, prefs);
    state = updateAccountSetup(state, { type: 'calendar.open', group }, prefs);
    const key = state.calendarDatePicker!.key;
    const draft = state.drafts[group];
    function navigate(intent: CalendarNavigationIntent) {
      state = updateAccountSetup(state, { type: 'calendar.navigate', key, revision: state.calendarDatePicker!.revision, intent }, prefs);
      assert.equal(state.drafts[group], draft);
    }
    navigate({ type: 'mode', mode: 'year' });
    const stale = { type: 'calendar.navigate' as const, key, revision: 0, intent: { type: 'mode' as const, mode: 'date' as const } };
    assert.equal(updateAccountSetup(state, stale, prefs), state);
    assert.equal(updateAccountSetup(state, { type: 'calendar.select', key, revision: 1, value: '2028-01-20' }, prefs), state);
    navigate({ type: 'choose', part: 'year', value: 2024 });
    assert.equal(state.calendarDatePicker?.year, 2024);
    assert.equal(state.calendarDatePicker?.revision, 2);
    navigate({ type: 'mode', mode: 'month' });
    navigate({ type: 'choose', part: 'month', value: 2 });
    navigate({ type: 'mode', mode: 'date' });
    assert.equal(updateAccountSetup(state, { type: 'calendar.select', key, revision: 0, value: '2024-02-29' }, prefs), state);
    assert.equal(updateAccountSetup(state, { type: 'calendar.select', key, revision: 5, value: '2024-02-30' }, prefs), state);
    state = updateAccountSetup(state, { type: 'calendar.select', key, revision: 5, value: '2024-02-29' }, prefs);
    assert.equal(state.calendarDatePicker, null);
    assert.equal(group === 'loan' ? state.drafts.loan?.firstEmiDate : state.drafts.investment?.startDate, '2024-02-29');
    state = updateAccountSetup(state, { type: 'calendar.open', group }, prefs);
    assert.equal(state.calendarDatePicker?.mode, 'date');
    assert.equal(state.calendarDatePicker?.revision, 0);
    assert.notEqual(state.calendarDatePicker?.key, key);
  }
});

test('all three civil modes expose consecutive presentation page identities without changing selected dates', () => {
  for (const mode of ['date', 'month', 'year'] as const) {
    const current = { ...picker, mode };
    for (const step of [-1, 1] as const) {
      const target = navigateCalendarPicker(current, { type: 'step', part: calendarPagePart(mode), step })!;
      assert.equal(calendarPageIndex(target) - calendarPageIndex(current), step);
      if (mode === 'year') assert.equal(target.year, current.year);
      if (mode !== 'date') assert.equal(target.month, current.month);
    }
  }
  const december = { ...picker, month: 12 };
  const january = navigateCalendarPicker(december, { type: 'step', part: 'month', step: 1 })!;
  assert.equal(calendarPageIndex(january), calendarPageIndex(december) + 1);
});

test('header spans match actual value changes across every month and picker mode', () => {
  const january = { ...picker, year: 2026, month: 1 };
  const yearSpan = calendarHeaderPageSpan(january, 'year');
  assert.ok(yearSpan);
  assert.equal(yearSpan[1] - yearSpan[0], 11);
  for (let month = 1; month <= 12; month++) {
    const current = { ...january, month };
    const page = calendarPageIndex(current);
    assert.deepEqual(calendarHeaderPageSpan(current, 'year'), yearSpan);
    assert.deepEqual(calendarHeaderPageSpan(current, 'month'), [page, page]);
  }
  const next = navigateCalendarPicker({ ...january, month: 12 }, { type: 'step', part: 'month', step: 1 })!;
  const prev = navigateCalendarPicker(january, { type: 'step', part: 'month', step: -1 })!;
  assert.equal(calendarHeaderPageSpan(next, 'year')![0], yearSpan[1] + 1);
  assert.equal(calendarHeaderPageSpan(prev, 'year')![1], yearSpan[0] - 1);
  const monthMode = { ...january, mode: 'month' as const };
  const yearMode = { ...january, mode: 'year' as const };
  assert.equal(calendarHeaderPageSpan(monthMode, 'month'), null);
  assert.deepEqual(calendarHeaderPageSpan(monthMode, 'year'), [calendarPageIndex(monthMode), calendarPageIndex(monthMode)]);
  assert.equal(calendarHeaderPageSpan(yearMode, 'month'), null);
  assert.equal(calendarHeaderPageSpan(yearMode, 'year'), null);
});
