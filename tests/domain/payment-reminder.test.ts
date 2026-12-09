import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_REMINDER_RULES, MAX_REMINDER_MONTHS, MAX_REMINDER_RULES, REMINDER_DAY_CHOICES, REMINDER_TIME_CHOICES,
  planMonthlyReminders, resolvePreferredDueDate, validateReminderRules,
} from '../../src/domain/reminders/payment-reminder';

const request = {
  accountId: 'card-1', dueDay: 8, rules: DEFAULT_REMINDER_RULES,
  firstDueMonth: '2026-12', monthCount: 1, after: { date: '2026-11-30', minutes: 0 },
};
const times = (input: unknown) => planMonthlyReminders(input).map(({ preferredDueDate, date, minutes }) => [preferredDueDate, date, minutes]);

test('default rules match the approved editor and explicit empty rules stay empty', () => {
  assert.deepEqual(DEFAULT_REMINDER_RULES, [{ days: 7, minutes: 540 }, { days: 0, minutes: 540 }]);
  assert.deepEqual(validateReminderRules([]), []);
  assert.deepEqual(planMonthlyReminders({ ...request, rules: [] }), []);
  assert.ok(Object.isFrozen(DEFAULT_REMINDER_RULES));
  assert.ok(DEFAULT_REMINDER_RULES.every(Object.isFrozen));
  assert.ok(Object.isFrozen(REMINDER_DAY_CHOICES) && Object.isFrozen(REMINDER_TIME_CHOICES));
});

test('rule validation is exact, canonical, detached and immutable', () => {
  const input = [{ days: 0, minutes: 540 }, { days: 7, minutes: 600 }, { days: 7, minutes: 480 }];
  const result = validateReminderRules(input);
  assert.deepEqual(result, [{ days: 7, minutes: 480 }, { days: 7, minutes: 600 }, { days: 0, minutes: 540 }]);
  assert.equal(input[0].days, 0);
  input[0].minutes = 720;
  assert.equal(result[2].minutes, 540);
  assert.ok(Object.isFrozen(result) && result.every(Object.isFrozen));
});

test('malformed, unsupported, sparse, duplicate and extra-field rules are refused', () => {
  for (const input of [null, {}, [null], new Array(1), [{ days: 7 }], [{ days: '7', minutes: 540 }],
    [{ days: -1, minutes: 540 }], [{ days: 2, minutes: 540 }], [{ days: 7.5, minutes: 540 }],
    [{ days: 7, minutes: 541 }], [{ days: 7, minutes: Infinity }], [{ days: 7, minutes: 1440 }],
    [{ days: 7, minutes: 540, id: 'unexpected' }], [{ days: 7, minutes: 540 }, { days: 7, minutes: 540 }]]) {
    assert.throws(() => validateReminderRules(input));
  }
});

test('all supported pairs fit a bounded rule set; repeated pairs never pass', () => {
  const rules = REMINDER_DAY_CHOICES.flatMap(days => REMINDER_TIME_CHOICES.map(minutes => ({ days, minutes })));
  assert.equal(rules.length, MAX_REMINDER_RULES);
  assert.equal(validateReminderRules(rules).length, MAX_REMINDER_RULES);
  assert.throws(() => validateReminderRules([...rules, rules[0]]));
});

test('day 8 produces seven-days-before and due-day candidates at 09:00', () => {
  assert.deepEqual(times(request), [
    ['2026-12-08', '2026-12-01', 540], ['2026-12-08', '2026-12-08', 540],
  ]);
});

test('short-month fallback handles Gregorian leap and century rules without drift', () => {
  assert.equal(resolvePreferredDueDate('2027-02', 31), '2027-02-28');
  assert.equal(resolvePreferredDueDate('2028-02', 31), '2028-02-29');
  assert.equal(resolvePreferredDueDate('1900-02', 31), '1900-02-28');
  assert.equal(resolvePreferredDueDate('2000-02', 31), '2000-02-29');
  assert.equal(resolvePreferredDueDate('2027-04', 31), '2027-04-30');
  assert.deepEqual(times({ ...request, dueDay: 31, firstDueMonth: '2027-01', monthCount: 3, rules: [{ days: 0, minutes: 540 }] }), [
    ['2027-01-31', '2027-01-31', 540], ['2027-02-28', '2027-02-28', 540], ['2027-03-31', '2027-03-31', 540],
  ]);
});

test('lead days can cross a month or year boundary', () => {
  const rule = [{ days: 15, minutes: 540 }];
  assert.deepEqual(times({ ...request, dueDay: 1, rules: rule, firstDueMonth: '2027-01' }),
    [['2027-01-01', '2026-12-17', 540]]);
  assert.deepEqual(times({ ...request, dueDay: 1, rules: [{ days: 7, minutes: 540 }], firstDueMonth: '2028-03' }),
    [['2028-03-01', '2028-02-23', 540]]);
});

test('cutoff skips past and current-minute candidates without changing future rules', () => {
  const rules = [{ days: 0, minutes: 480 }, { days: 0, minutes: 540 }, { days: 0, minutes: 600 }, { days: 7, minutes: 540 }];
  assert.deepEqual(times({ ...request, rules, after: { date: '2026-12-08', minutes: 540 } }),
    [['2026-12-08', '2026-12-08', 600]]);
  assert.deepEqual(times({ ...request, after: { date: '2026-12-09', minutes: 0 } }), []);
});

test('occurrence keys are account-scoped, deterministic, independent of input rule order and immutable', () => {
  const result = planMonthlyReminders(request);
  assert.deepEqual(result, planMonthlyReminders({ ...request, rules: [...DEFAULT_REMINDER_RULES].reverse() }));
  assert.ok(Object.isFrozen(result) && result.every(Object.isFrozen));
  assert.equal(new Set(result.map(row => row.key)).size, result.length);
  const other = planMonthlyReminders({ ...request, accountId: 'card-2' });
  assert.ok(other.every(row => !result.some(old => old.key === row.key)));
  assert.ok(result.every(row => row.accountId === 'card-1'));
  assert.notEqual(result[0].key, planMonthlyReminders({ ...request, dueDay: 9 })[0].key);
});

test('calendar and horizon inputs reject invalid types and unsupported ranges', () => {
  for (const patch of [{ accountId: '' }, { accountId: ['card-1'] }, { dueDay: 0 }, { dueDay: 32 }, { dueDay: '8' },
    { dueDay: 1.5 }, { firstDueMonth: '2026-00' }, { firstDueMonth: '2026-13' }, { firstDueMonth: '2026-2' },
    { firstDueMonth: '0000-01' }, { monthCount: 0 }, { monthCount: MAX_REMINDER_MONTHS + 1 },
    { monthCount: 1.5 }, { after: { date: '2026-02-29', minutes: 0 } }, { after: { date: '2026-12-01', minutes: 1440 } },
    { after: { date: '2026-12-01', minutes: '0' } }, { extra: true }]) {
    assert.throws(() => planMonthlyReminders({ ...request, ...patch }));
  }
  assert.throws(() => resolvePreferredDueDate('2026-12', null));
});

test('date bounds reject underflow and overflow instead of wrapping or silently omitting candidates', () => {
  assert.throws(() => planMonthlyReminders({ ...request, firstDueMonth: '0001-01', dueDay: 1,
    after: { date: '0001-01-01', minutes: 0 } }));
  assert.throws(() => planMonthlyReminders({ ...request, firstDueMonth: '9999-12', monthCount: 2, rules: [] }));
  assert.equal(resolvePreferredDueDate('0001-01', 31), '0001-01-31');
  assert.equal(resolvePreferredDueDate('9999-12', 31), '9999-12-31');
});

test('a full horizon is bounded and chronologically ordered with no duplicate keys', () => {
  const rules = REMINDER_DAY_CHOICES.flatMap(days => REMINDER_TIME_CHOICES.map(minutes => ({ days, minutes })));
  const rows = planMonthlyReminders({ ...request, firstDueMonth: '2027-01', dueDay: 1, rules, monthCount: MAX_REMINDER_MONTHS });
  assert.equal(rows.length, MAX_REMINDER_MONTHS * MAX_REMINDER_RULES);
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
  for (let index = 1; index < rows.length; index++) {
    const a = rows[index - 1], b = rows[index];
    assert.ok(a.date < b.date || (a.date === b.date && a.minutes <= b.minutes));
  }
});
