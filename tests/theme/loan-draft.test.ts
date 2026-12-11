import { switchCurrency } from './account-currency-fixture';
import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createAccountSetupSession, reconcileAccountSetup, updateAccountSetup } from '../../src/features/accounts/account-setup-session';
import { daysInCalendarMonth, encodeCalendarDate, formatCalendarDate, formatCalendarDateDisplay, formatCalendarNavigationLabel, localCalendarToday, moveCalendarMonth, parseCalendarDate } from '../../src/features/accounts/calendar-date-draft';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['INR', 'EUR'] };
const today = '2028-01-31';

test('Borrowed-only Loan draft has no direction, initializes from explicit local date and isolates money fields', () => {
  const initial = createAccountSetupSession();
  assert.equal(updateAccountSetup(initial, { type: 'group.select', group: 'loan' }, prefs), initial);
  assert.equal(updateAccountSetup(initial, { type: 'group.select', group: 'loan', today: '2027-02-29' }, prefs), initial);
  let state = updateAccountSetup(initial, { type: 'group.select', group: 'loan', today }, prefs);
  assert.deepEqual(state.drafts.loan, {
    name: '', currency: 'USD', principal: '', emiAmount: '', fees: '', otherCharges: '', interestRate: '', startDate: today, firstEmiDate: today, moreDetailsOpen: false,
  });
  assert.equal(updateAccountSetup(state, { type: 'mode', action: { type: 'open' } }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'loan.money', field: 'fees', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'hidden' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'loan.rate', value: 'hidden' }, prefs), state);
  state = updateAccountSetup(state, { type: 'name', group: 'loan', formRevision: state.formRevision, value: 'Example loan' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.money', field: 'principal', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '9000' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.money', field: 'emiAmount', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '120.25' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.money', field: 'fees', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '10' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.rate', value: '8.5' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  assert.equal(state.drafts.loan?.fees, '10');
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  const loan = state.drafts.loan;
  assert.equal(switchCurrency(state, 'loan', 'GBP', prefs), state);
  assert.equal(switchCurrency(state, 'loan', 'USD', prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'wallet' }, prefs);
  state = updateAccountSetup(state, { type: 'amount', group: 'wallet', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: '12' }, prefs);
  const wallet = state.drafts.wallet;
  assert.equal(updateAccountSetup(state, { type: 'loan.money', field: 'principal', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'loan', today: '2028-02-01' }, prefs);
  assert.equal(state.drafts.loan, loan);
  state = switchCurrency(state, 'loan', 'EUR', prefs);
  assert.deepEqual(state.drafts.loan, { name: 'Example loan', currency: 'EUR', principal: '', emiAmount: '', fees: '', otherCharges: '', interestRate: '8.5', startDate: today, firstEmiDate: today, moreDetailsOpen: true });
  state = updateAccountSetup(state, { type: 'loan.money', field: 'principal', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '11' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.money', field: 'emiAmount', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '2' }, prefs);
  state = updateAccountSetup(state, { type: 'loan.money', field: 'fees', currency: 'EUR', moneyRevision: 1, formRevision: state.formRevision, value: '1' }, prefs);
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'wallet' }, prefs);
  state = reconcileAccountSetup(state, { ...prefs, subCodes: ['INR'] });
  assert.deepEqual(state.drafts.loan, { name: 'Example loan', currency: 'USD', principal: '', emiAmount: '', fees: '', otherCharges: '', interestRate: '8.5', startDate: today, firstEmiDate: today, moreDetailsOpen: true });
  assert.equal(state.drafts.wallet, wallet);
  assert.equal(reconcileAccountSetup(state, prefs), state);
  assert.equal(createAccountSetupSession().drafts.loan, undefined);
});

test('Civil date helpers validate Gregorian leap years, local date, year boundaries and invalid values', () => {
  assert.equal(daysInCalendarMonth(2000, 2), 29);
  assert.equal(daysInCalendarMonth(1900, 2), 28);
  assert.equal(daysInCalendarMonth(2028, 2), 29);
  assert.equal(daysInCalendarMonth(2027, 2), 28);
  assert.equal(daysInCalendarMonth(2028, 4), 30);
  assert.equal(daysInCalendarMonth(2028, 13), 0);
  for (const value of ['2027-02-29', '2028-04-31', '2028-00-01', '2028-1-01', '0000-01-01', '2028-01-00']) assert.equal(parseCalendarDate(value), null);
  assert.equal(encodeCalendarDate(2028, 2, 29), '2028-02-29');
  assert.equal(encodeCalendarDate(2028, 2, 30), null);
  assert.equal(encodeCalendarDate(2028, 2, 1.5), null);
  assert.equal(formatCalendarDate('2028-02-29'), '29 February 2028');
  assert.deepEqual(formatCalendarDateDisplay('2028-02-29'), { day: '29', suffix: 'February 2028' });
  assert.deepEqual(formatCalendarDateDisplay('2026-12-07'), { day: '07', suffix: 'December 2026' });
  assert.deepEqual(formatCalendarDateDisplay('2026-02-29'), { day: '', suffix: '' });
  assert.equal(localCalendarToday(new Date(2028, 0, 31, 23, 59)), today);
  assert.equal(localCalendarToday(new Date(NaN)), null);
  assert.deepEqual(moveCalendarMonth({ year: 2028, month: 12 }, 'month', 1), { year: 2029, month: 1 });
  assert.deepEqual(moveCalendarMonth({ year: 2028, month: 1 }, 'month', -1), { year: 2027, month: 12 });
  assert.equal(moveCalendarMonth({ year: 1, month: 1 }, 'month', -1), null);
  assert.equal(moveCalendarMonth({ year: 9999, month: 12 }, 'year', 1), null);
});

test('First EMI date picker guards stale keys and modal actions; navigation/cancel does not edit the draft', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'loan', today }, prefs);
  state = updateAccountSetup(state, { type: 'calendar.open', group: 'loan' }, prefs);
  const first = state.calendarDatePicker!.key;
  const loan = state.drafts.loan;
  state = updateAccountSetup(state, { type: 'calendar.navigate', key: first, revision: 0, intent: { type: 'step', part: 'month', step: 1 } }, prefs);
  assert.deepEqual(state.calendarDatePicker, { key: first, group: 'loan', year: 2028, month: 2, mode: 'date', revision: 1, yearPageStart: 2017 });
  assert.equal(state.drafts.loan, loan);
  assert.equal(updateAccountSetup(state, { type: 'calendar.select', key: first, revision: 1, value: '2028-01-29' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'calendar.open', group: 'investment' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'calendar.select', key: first, revision: 1, value: '2028-02-30' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'calendar.select', key: first, revision: 1, value: '2028-02-29' }, null), state);
  assert.equal(updateAccountSetup(state, { type: 'picker.open' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'card.day.open', field: 'dueDay' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'loan.money', field: 'principal', currency: 'USD', moneyRevision: 0, formRevision: state.formRevision, value: 'stale' }, prefs), state);
  state = updateAccountSetup(state, { type: 'calendar.close', key: first }, null);
  assert.equal(state.calendarDatePicker, null);
  assert.equal(state.drafts.loan, loan);
  state = updateAccountSetup(state, { type: 'calendar.open', group: 'loan' }, prefs);
  const second = state.calendarDatePicker!.key;
  assert.notEqual(first, second);
  assert.equal(updateAccountSetup(state, { type: 'calendar.close', key: first }, prefs), state);
  assert.equal(updateAccountSetup(state, { type: 'calendar.select', key: first, revision: 1, value: '2028-01-28' }, prefs), state);
  state = updateAccountSetup(state, { type: 'calendar.navigate', key: second, revision: 0, intent: { type: 'step', part: 'month', step: 1 } }, prefs);
  state = updateAccountSetup(state, { type: 'calendar.select', key: second, revision: 1, value: '2028-02-29' }, prefs);
  assert.equal(state.calendarDatePicker, null);
  assert.equal(state.drafts.loan?.firstEmiDate, '2028-02-29');
});

test('calendar header abbreviates all months without changing full date or accessibility labels', () => {
  const full = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const short = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  full.forEach((name, index) => {
    assert.deepEqual(formatCalendarNavigationLabel({ year: 2026, month: index + 1 }, 'month'), { label: short[index], accessibilityLabel: name });
    assert.deepEqual(formatCalendarDateDisplay('2026-' + String(index + 1).padStart(2, '0') + '-01'), { day: '01', suffix: name + ' 2026' });
  });
  assert.deepEqual(formatCalendarNavigationLabel({ year: 2026, month: 12 }, 'year'), { label: '2026', accessibilityLabel: '2026' });
  assert.deepEqual(formatCalendarNavigationLabel({ year: 1, month: 1 }, 'year'), { label: '0001', accessibilityLabel: '0001' });
  assert.deepEqual(formatCalendarNavigationLabel({ year: 2026, month: 13 }, 'month'), { label: '', accessibilityLabel: '' });
});

test('Loan Start Date uses a separate calendar target and rejects stale first-field callbacks', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'loan', today }, prefs);
  state = updateAccountSetup(state, { type: 'calendar.open', group: 'loan', loanField: 'startDate' }, prefs);
  const start = state.calendarDatePicker; assert.ok(start);
  assert.equal(start.loanField, 'startDate');
  state = updateAccountSetup(state, { type: 'calendar.navigate', key: start.key, revision: start.revision,
    intent: { type: 'step', part: 'month', step: -1 } }, prefs);
  const moved = state.calendarDatePicker; assert.ok(moved);
  assert.equal(moved.loanField, 'startDate');
  assert.equal(updateAccountSetup(state, { type: 'calendar.select', key: start.key, revision: start.revision, value: '2027-12-10' }, prefs), state);
  state = updateAccountSetup(state, { type: 'calendar.select', key: moved.key, revision: moved.revision, value: '2027-12-10' }, prefs);
  assert.equal(state.drafts.loan?.startDate, '2027-12-10');
  assert.equal(state.drafts.loan?.firstEmiDate, today);
  state = updateAccountSetup(state, { type: 'calendar.open', group: 'loan' }, prefs);
  const emi = state.calendarDatePicker; assert.ok(emi);
  assert.notEqual(emi.key, moved.key);
  assert.equal(updateAccountSetup(state, { type: 'calendar.select', key: moved.key, revision: moved.revision, value: '2028-01-20' }, prefs), state);
  state = updateAccountSetup(state, { type: 'calendar.select', key: emi.key, revision: emi.revision, value: '2028-01-20' }, prefs);
  assert.equal(state.drafts.loan?.firstEmiDate, '2028-01-20');
  assert.equal(state.drafts.loan?.startDate, '2027-12-10');
  state = updateAccountSetup(state, { type: 'picker.open' }, prefs);
  state = updateAccountSetup(state, { type: 'group.select', group: 'investment', today }, prefs);
  assert.equal(updateAccountSetup(state, { type: 'calendar.open', group: 'investment', loanField: 'startDate' }, prefs), state);
});

test('Other Charges require More Details and reset with currency even when no other amount is entered', () => {
  let state = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group: 'loan', today }, prefs);
  const edit = (value: string) => ({ type: 'loan.money' as const, field: 'otherCharges' as const, value,
    currency: state.drafts.loan!.currency, moneyRevision: state.moneyRevisions.loan, formRevision: state.formRevision });
  assert.equal(updateAccountSetup(state, edit('25'), prefs), state);
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  state = updateAccountSetup(state, edit('25.50'), prefs);
  const stale = edit('50');
  state = updateAccountSetup(state, edit('10000000'), prefs);
  assert.equal(state.drafts.loan?.otherCharges, '25.50');
  assert.deepEqual(state.moneyInputErrors.loan, ['otherCharges']);
  state = updateAccountSetup(state, edit('25.50'), prefs);
  assert.equal(state.moneyInputErrors.loan?.length, 0);
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  assert.equal(state.drafts.loan?.otherCharges, '25.50');
  state = switchCurrency(state, 'loan', 'EUR', prefs);
  assert.equal(state.drafts.loan?.otherCharges, '');
  assert.equal(state.drafts.loan?.startDate, today);
  state = updateAccountSetup(state, { type: 'loan.details.toggle' }, prefs);
  assert.equal(updateAccountSetup(state, stale, prefs), state);
});
