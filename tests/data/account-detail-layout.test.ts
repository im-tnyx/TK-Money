import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAccountDetail, projectAccountDetailBilling } from '../../src/features/accounts/account-detail-model';
import type { AccountHistory, AccountMovement } from '../../src/features/accounts/application/account-history';
import { createMoney, type Money } from '../../src/domain/money/money';

const format = (money: Money) => money.currency + ' ' + money.minorUnits;
const account = { id: 'cash', name: 'Cash', type: 'cash', currency: 'INR', status: 'active' } as const;
function movement(id: string, effectiveDate: string, minorUnits: number, recordedAt = effectiveDate + 'T12:00:00.000Z'): AccountMovement {
  return { id, accountId: account.id, kind: minorUnits < 0 ? 'expense' : 'income', effectiveDate, recordedAt, money: createMoney('INR', minorUnits) };
}
function history(movements: readonly AccountMovement[], balance: number): AccountHistory {
  return { account, movements, balance: createMoney('INR', balance) };
}

test('date header uses effective civil date, not recorded timestamp or device timezone', () => {
  const model = buildAccountDetail(account.id, history([
    movement('new', '2026-11-10', 200, '2026-12-08T00:00:00.000Z'),
    movement('old', '2024-02-29', 100),
    movement('early', '0001-01-01', 50),
  ], 350), format);
  assert.deepEqual(model.days.map(({ date, dayOfMonth, weekday, monthYear }) => ({ date, dayOfMonth, weekday, monthYear })), [
    { date: '2026-11-10', dayOfMonth: '10', weekday: 'Tue', monthYear: '11/2026' },
    { date: '2024-02-29', dayOfMonth: '29', weekday: 'Thu', monthYear: '02/2024' },
    { date: '0001-01-01', dayOfMonth: '1', weekday: 'Mon', monthYear: '01/0001' },
  ]);
});

test('running balance follows exact reverse display ordering across dates and tied timestamps', () => {
  const rows = [
    movement('c', '2026-11-10', -500), movement('a', '2026-11-09', 2000),
    movement('b', '2026-11-10', -2500), movement('d', '2026-11-11', 300),
  ];
  const model = buildAccountDetail(account.id, history(rows, -700), format);
  assert.deepEqual(model.days.flatMap(day => day.rows.map(row => [row.id, row.runningBalance])), [
    ['d', 'INR -700'], ['c', 'INR -1000'], ['b', 'INR -500'], ['a', 'INR 2000'],
  ]);
  assert.deepEqual(buildAccountDetail(account.id, history([...rows].reverse(), -700), format), model);
  assert.equal(model.days[1].deposit, 'INR 0');
  assert.equal(model.days[1].withdraw, 'INR 3000');
});

test('running balances retain safe integer precision, including a zero balance after withdrawal', () => {
  const max = Number.MAX_SAFE_INTEGER;
  const model = buildAccountDetail(account.id, history([
    movement('a', '2026-11-09', max),
    movement('b', '2026-11-10', -max),
  ], 0), format);
  assert.equal(model.days[0].rows[0].runningBalance, 'INR 0');
  assert.equal(model.days[1].rows[0].runningBalance, 'INR ' + max);
  assert.deepEqual(buildAccountDetail(account.id, history([], 0), format).days, []);
  assert.throws(() => buildAccountDetail(account.id, history([movement('a', '2026-11-09', 100)], 99), format));
});

test('transaction time uses recorded instant in device locale without changing civil date or running balance', () => {
  const recordedAt = '2026-12-08T23:45:00.000Z';
  const model = buildAccountDetail(account.id, history([movement('late', '2026-12-07', 100, recordedAt)], 100), format);
  assert.equal(model.days[0].date, '2026-12-07');
  assert.equal(model.days[0].rows[0].time, new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(recordedAt)));
  assert.equal(model.days[0].rows[0].runningBalance, 'INR 100');
});


test('monthly totals exclude opening positions and other months while current balance and history reconcile', () => {
  const opening = { ...movement('opening', '2026-12-01', 5000), kind: 'opening' as const };
  const rows = [opening, movement('old', '2026-11-30', 1000), movement('in', '2026-12-02', 1200), movement('out', '2026-12-03', -400), movement('next', '2027-01-01', 200)];
  const model = buildAccountDetail(account.id, history(rows, 7000), format, '2026-12');
  assert.deepEqual(model.monthly, { month: '2026-12', deposit: 'INR 1200', withdraw: 'INR 400', total: 'INR 800' });
  assert.equal(model.balance, 'INR 7000');
  assert.equal(model.days.length, 5);
  assert.deepEqual(buildAccountDetail(account.id, history(rows, 7000), format, '2027-01').monthly, { month: '2027-01', deposit: 'INR 200', withdraw: 'INR 0', total: 'INR 200' });
  assert.throws(() => buildAccountDetail(account.id, history(rows, 7000), format, '2026-13'));
});

test('credit card monthly net is debt movement, outstanding is current positive magnitude, statement remains unknown', () => {
  const h = { ...history([movement('old', '2026-11-30', -10000), movement('credit', '2026-12-01', 5000), movement('spend', '2026-12-02', -20000)], -25000),
    account: { ...account, type: 'credit-card' as const }, cardTerms: { creditLimit: createMoney('INR', 100000), dueDay: 8 } };
  const model = buildAccountDetail(account.id, h, format, '2026-12');
  assert.equal(model.monthly.total, 'INR 15000');
  assert.deepEqual(model.creditCard, { outstanding: 'INR 25000', totalLimit: 'INR 100000', availableLimit: 'INR 75000', utilisation: { percentage: '25%', progress: 0.25, status: 'On Track' }, dueDay: 8, amountDue: null });
  const over = buildAccountDetail(account.id, { ...h, cardTerms: { creditLimit: createMoney('INR', 24950), dueDay: 8 } }, format, '2026-12');
  assert.equal(over.creditCard?.utilisation?.percentage, '100.2%');
  assert.equal(over.creditCard?.utilisation?.status, 'Over Utilised');
  assert.equal(over.creditCard?.utilisation?.progress, 1);
  assert.equal(buildAccountDetail(account.id, { ...h, cardTerms: undefined }, format, '2026-12').creditCard?.utilisation, null);
  assert.throws(() => buildAccountDetail(account.id, { ...h, cardTerms: { creditLimit: createMoney('USD', 100000), dueDay: 8 } }, format));
});

test('history opening adjustment hint preserves movement labels, daily gross totals and monthly activity', () => {
  const opening = { ...movement('opening', '2026-12-01', 5000), kind: 'opening' as const };
  const rows = [opening, movement('in', '2026-12-01', 1200), movement('out', '2026-12-01', -400)];
  const model = buildAccountDetail(account.id, history(rows, 5800), format, '2026-12');
  assert.equal(model.days.length, 1);
  assert.equal(model.days[0].deposit, 'INR 6200');
  assert.equal(model.days[0].withdraw, 'INR 400');
  assert.deepEqual(model.monthly, { month: '2026-12', deposit: 'INR 1200', withdraw: 'INR 400', total: 'INR 800' });
  assert.equal(model.balance, 'INR 5800');
  const display = model.days[0].rows.map(({ id, label, subtitle, amount, direction }) => ({ id, label, subtitle, amount, direction }));
  assert.deepEqual(display, [
    { id: 'out', label: 'Expense', subtitle: 'Cash', amount: 'INR -400', direction: 'withdraw' },
    { id: 'opening', label: 'Opening Balance', subtitle: 'Adjustment · Cash', amount: 'INR 5000', direction: 'deposit' },
    { id: 'in', label: 'Income', subtitle: 'Cash', amount: 'INR 1200', direction: 'deposit' },
  ]);
});

test('Billing cycle uses configured day, excludes opening activity and keeps current outstanding independent of selection', () => {
  const rows = [{ ...movement('opening', '2026-10-16', -10000), kind: 'opening' as const },
    movement('prior', '2026-11-15', -2000), movement('start', '2026-11-16', 3000),
    movement('close', '2026-12-15', -5000), movement('next', '2026-12-16', -1000)];
  const h = { ...history(rows, -15000), account: { ...account, type: 'credit-card' as const },
    cardTerms: { creditLimit: createMoney('INR', 100000), dueDay: 8, billingDay: 15 } };
  const model = buildAccountDetail(account.id, h, format, '2026-12', '2026-12-10');
  assert.deepEqual(model.cardBillingCycles, [
    { start: '2026-11-16', end: '2026-12-15', current: true, deposit: 'INR 3000', withdraw: 'INR 5000', total: 'INR 2000' },
    { start: '2026-12-16', end: '2027-01-15', current: false, deposit: 'INR 0', withdraw: 'INR 1000', total: 'INR 1000' },
    { start: '2026-10-16', end: '2026-11-15', current: false, deposit: 'INR 0', withdraw: 'INR 2000', total: 'INR 2000' },
  ]);
  assert.equal(model.creditCard?.outstanding, 'INR 15000');
  assert.equal(model.creditCard?.amountDue, null);
  assert.equal(model.days.length, 5);
  const initial = projectAccountDetailBilling(model, null);
  assert.equal(initial.cycle, model.cardBillingCycles?.[0]);
  assert.equal(initial.activity, initial.cycle);
  assert.deepEqual(initial.visibleDays?.map(day => day.date), ['2026-12-15', '2026-11-16']);
  const previous = projectAccountDetailBilling(model, { accountId: model.accountId, end: '2026-11-15' });
  assert.equal(previous.cycle, model.cardBillingCycles?.[2]);
  assert.equal(previous.activity, previous.cycle);
  assert.deepEqual(previous.visibleDays?.map(day => day.date), ['2026-11-15', '2026-10-16']);
  assert.equal(projectAccountDetailBilling(model, { accountId: 'other', end: '2026-11-15' }).cycle, initial.cycle);
  assert.equal(projectAccountDetailBilling(model, { accountId: model.accountId, end: '2025-01-01' }).cycle, initial.cycle);
  assert.equal(model.creditCard?.outstanding, 'INR 15000');
  const next = buildAccountDetail(account.id, h, format, '2026-11', '2026-12-16');
  assert.equal(next.cardBillingCycles?.[0]?.end, '2027-01-15');
  assert.deepEqual(next.creditCard, model.creditCard);
  assert.deepEqual(next.days, model.days);
  assert.equal(buildAccountDetail(account.id, { ...h, cardTerms: { creditLimit: h.cardTerms.creditLimit, dueDay: 8 } }, format).cardBillingCycles, undefined);
  assert.throws(() => buildAccountDetail(account.id, { ...h, cardTerms: { ...h.cardTerms, billingDay: 32 } }, format));
});

test('Zero credit card position exposes empty current cycle without invented statement or history', () => {
  const h = { ...history([], 0), account: { ...account, type: 'credit-card' as const },
    cardTerms: { creditLimit: createMoney('INR', 100000), dueDay: 8, billingDay: 31 } };
  const model = buildAccountDetail(account.id, h, format, '2028-02', '2028-02-29');
  assert.deepEqual(model.cardBillingCycles, [{ start: '2028-02-01', end: '2028-02-29', current: true, deposit: 'INR 0', withdraw: 'INR 0', total: 'INR 0' }]);
  assert.deepEqual(model.days, []);
  assert.equal(model.creditCard?.amountDue, null);
});

test('latest effective date is first and latest recorded instant wins over lexical ID within a day', () => {
  const rows = [
    movement('z-morning', '2026-12-11', 100, '2026-12-11T09:00:00.000Z'),
    movement('a-evening', '2026-12-11', -50, '2026-12-11T20:00:00.000Z'),
    movement('old-date', '2026-12-10', 200, '2026-12-12T10:00:00.000Z'),
  ];
  const model = buildAccountDetail(account.id, history(rows, 250), format);
  assert.deepEqual(model.days.map(day => day.date), ['2026-12-11', '2026-12-10']);
  assert.deepEqual(model.days.flatMap(day => day.rows.map(row => [row.id, row.runningBalance])), [
    ['a-evening', 'INR 250'], ['z-morning', 'INR 300'], ['old-date', 'INR 200'],
  ]);
  assert.deepEqual(buildAccountDetail(account.id, history([...rows].reverse(), 250), format), model);
});

test('Detail billing presentation preserves non-card monthly activity and unavailable-cycle history', () => {
  const rows = [movement('old', '2026-11-30', 100), movement('recent', '2026-12-01', 200)];
  const cash = buildAccountDetail(account.id, history(rows, 300), format, '2026-12');
  const ordinary = projectAccountDetailBilling(cash, null);
  assert.equal(ordinary.cycle, undefined);
  assert.equal(ordinary.activity, cash.monthly);
  assert.equal(ordinary.visibleDays, cash.days);
  const unavailable = buildAccountDetail(account.id, { ...history([movement('debt', '2026-12-01', -100)], -100),
    account: { ...account, type: 'credit-card' as const }, cardTerms: { creditLimit: createMoney('INR', 100000), dueDay: 8 } }, format, '2026-12');
  const fallback = projectAccountDetailBilling(unavailable, null);
  assert.equal(fallback.cycle, undefined);
  assert.equal(fallback.activity, undefined);
  assert.equal(fallback.visibleDays, unavailable.days);
  assert.deepEqual(projectAccountDetailBilling(null, null), { cycle: undefined, activity: undefined, visibleDays: undefined });
});
