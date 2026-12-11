import assert from 'node:assert/strict';
import test from 'node:test';
import type { AccountDetailModel, LoanDetailModel } from '../../src/features/accounts/account-detail-model';
import { buildLoanMonthlyCards, orderLoanMonthlyCardsForDisplay, previewLoanMonthlyCards } from '../../src/features/accounts/loan-monthly-presentation';

type ScheduleItem = LoanDetailModel['schedule'][number];
type Day = AccountDetailModel['days'][number];
type Movement = Day['rows'][number];

function scheduled(date: string, installment: number, throughConfirmation = false): ScheduleItem {
  return { date, installment, throughConfirmation, monthLabel: date.slice(0, 7),
    payment: '5000', principal: '4000', interest: '1000', remainingPrincipal: '10000' };
}
function movement(id: string, label: string, amount: string): Movement {
  return { id, label, amount, subtitle: 'Synthetic read projection', runningBalance: '0', time: '10:00', direction: 'withdraw' };
}
function day(date: string, ...rows: Movement[]): Day {
  return { date, dayOfMonth: date.slice(8), weekday: 'Mon', monthYear: date.slice(0, 7), deposit: '0', withdraw: '0', rows };
}

test('Loan month cards keep schedules and movements distinct and group by civil month without financial inference', () => {
  const schedule = [scheduled('2027-01-10', 1), scheduled('2027-02-10', 2)];
  // Display-only future-shaped movements: this test grants no admission or posting capability.
  const days = [day('2027-03-01', movement('fee-3', 'Other Charge', '-100')),
    day('2027-01-15', movement('fee-2', 'Other Charge', '-200')),
    day('2027-01-12', movement('fee-1', 'Bounce Charge', '-350')),
    day('2027-01-10', movement('emi-1', 'EMI Payment', '-5000'))];
  const cards = buildLoanMonthlyCards(schedule, days);
  assert.deepEqual(cards.map(card => card.month), ['2027-01', '2027-02', '2027-03']);
  assert.deepEqual(cards.flatMap(card => card.scheduled), schedule);
  assert.deepEqual(cards[0]?.posted.map(row => [row.id, row.amount, row.date]), [
    ['fee-2', '-200', '2027-01-15'], ['fee-1', '-350', '2027-01-12'], ['emi-1', '-5000', '2027-01-10']]);
  assert.equal(cards[1]?.posted.length, 0);
  assert.equal(cards[2]?.scheduled.length, 0);
  assert.equal(cards[2]?.posted[0]?.label, 'Other Charge');
  assert.ok(cards.every(card => !Object.hasOwn(card, 'totalPaid')));
  assert.equal(cards.flatMap(card => card.posted).length, 4);
});

test('Loan inline history previews only the latest recorded month, without scheduled rows', () => {
  const schedule = [scheduled('2026-11-10', 1, true), scheduled('2026-12-10', 2, true),
    scheduled('2027-01-10', 3), scheduled('2027-02-10', 4), scheduled('2027-03-10', 5), scheduled('2027-04-10', 6)];
  const days = [day('2026-12-10', movement('opening', 'Opening Balance', '-10000')),
    day('2027-01-11', movement('fee', 'Other Charge', '-100'))];
  const cards = buildLoanMonthlyCards(schedule, days);
  assert.equal(cards.length, 6);
  const preview = previewLoanMonthlyCards(cards);
  assert.deepEqual(preview.map(card => card.month), ['2027-01']);
  assert.deepEqual(preview[0]?.scheduled, []);
  assert.deepEqual(preview[0]?.posted.map(row => row.id), ['fee']);
  assert.equal(preview[0]?.posted, cards.find(card => card.month === '2027-01')?.posted);
  assert.equal(cards.find(card => card.month === '2027-01')?.scheduled.length, 1);
  assert.deepEqual(cards.flatMap(card => card.scheduled), schedule);
  assert.deepEqual(previewLoanMonthlyCards(buildLoanMonthlyCards(schedule, [])), []);
  assert.deepEqual(previewLoanMonthlyCards([...cards].reverse()), preview);
  assert.equal(Object.isFrozen(preview), true);
  assert.equal(Object.isFrozen(preview[0]?.scheduled), true);
  assert.equal(cards.find(card => card.month === '2026-12')?.posted[0]?.id, 'opening');
  assert.deepEqual(previewLoanMonthlyCards(buildLoanMonthlyCards([], days)).map(card => card.month), ['2027-01']);
  assert.deepEqual(previewLoanMonthlyCards(buildLoanMonthlyCards(schedule.slice(0, 2), [])), []);
  assert.deepEqual(buildLoanMonthlyCards([], []), []);
});

test('Loan display orders recorded months newest first while schedule-only months remain chronological', () => {
  const schedule = [scheduled('2026-11-10', 1, true), scheduled('2026-12-10', 2, true),
    scheduled('2027-01-10', 3), scheduled('2027-02-10', 4), scheduled('2027-03-10', 5), scheduled('2027-04-10', 6)];
  const days = [day('2027-02-12', movement('newer', 'Other Charge', '-100'), movement('earlier', 'Other Charge', '-200')),
    day('2026-12-10', movement('opening', 'Opening Balance', '-10000'))];
  const months = buildLoanMonthlyCards(schedule, days);
  const display = orderLoanMonthlyCardsForDisplay(months);
  assert.deepEqual(display.map(card => card.month), ['2027-02', '2026-12', '2026-11', '2027-01', '2027-03', '2027-04']);
  assert.deepEqual(display[0]?.posted.map(row => row.id), ['newer', 'earlier']);
  assert.deepEqual(months.flatMap(card => card.scheduled), schedule);
  assert.equal(display[0], months.find(card => card.month === '2027-02'));
  assert.deepEqual(previewLoanMonthlyCards(months).map(card => card.month), ['2027-02']);
  assert.deepEqual(previewLoanMonthlyCards(months)[0]?.scheduled, []);
  assert.deepEqual(orderLoanMonthlyCardsForDisplay(buildLoanMonthlyCards(schedule, [])).map(card => card.month), schedule.map(row => row.date.slice(0, 7)));
  assert.deepEqual(orderLoanMonthlyCardsForDisplay([]), []);
});
