import assert from 'node:assert/strict';
import test from 'node:test';
import type { AccountDetailModel } from '../../src/features/accounts/account-detail-model';
import { buildPostedMovementMonths } from '../../src/features/accounts/account-monthly-history';

type Day = AccountDetailModel['days'][number];
type Movement = Day['rows'][number];

function movement(id: string, label: string, amount: string, direction: Movement['direction'] = 'deposit'): Movement {
  return { id, label, amount, direction, subtitle: 'Synthetic read projection', time: '10:00', runningBalance: '1000' };
}
function day(date: string, ...rows: Movement[]): Day {
  return { date, dayOfMonth: date.slice(8), weekday: 'Mon', monthYear: date.slice(0, 7), deposit: '0', withdraw: '0', rows };
}

test('Shared posted month grouping retains exact movements, civil dates, month ordering and row order', () => {
  const opening = movement('opening', 'Recorded Opening Position', '1000.25');
  // Future-shaped display data only: no new posting or recognition policy.
  const charge = movement('charge', 'Other Charge', '-15', 'withdraw');
  const dividend = movement('dividend', 'Dividend', '20');
  const redemption = movement('redemption', 'Redemption', '-200', 'withdraw');
  const days = [day('2027-01-03', redemption), day('2026-12-15', charge, dividend), day('2026-12-09', opening)];
  const months = buildPostedMovementMonths(days);
  assert.deepEqual(months.map(month => month.month), ['2026-12', '2027-01']);
  assert.deepEqual(months[0]?.posted, [{ ...charge, date: '2026-12-15' }, { ...dividend, date: '2026-12-15' }, { ...opening, date: '2026-12-09' }]);
  assert.deepEqual(months[1]?.posted, [{ ...redemption, date: '2027-01-03' }]);
  assert.equal(Object.hasOwn(months[0]!, 'totalPaid'), false);
  assert.equal(Object.hasOwn(months[0]!, 'scheduled'), false);
  assert.equal(Object.hasOwn(opening, 'date'), false);
  assert.equal(Object.isFrozen(months[0]?.posted), true);
});

test('Zero positions and empty days produce no fabricated monthly entries', () => {
  assert.deepEqual(buildPostedMovementMonths([]), []);
  assert.deepEqual(buildPostedMovementMonths([day('2026-12-09')]), []);
});
