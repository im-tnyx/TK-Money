import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAccountDetail } from '../../src/features/accounts/account-detail-model';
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
