import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_REMINDER_RULES, type PaymentReminderCandidate } from '../../src/domain/reminders/payment-reminder';
import { PAYMENT_REMINDER_NAMESPACE, planReminderReconciliation,
  type PendingNotification, type ReminderNotificationRequest, type ResolveReminderTrigger } from '../../src/domain/reminders/notification-reconciliation';

const preference = { accountId: 'card-a', dueDay: 8, revision: 1, rules: DEFAULT_REMINDER_RULES };
const request = { preference, permission: 'granted', firstDueMonth: '2027-01', monthCount: 1,
  after: { date: '2026-12-31', minutes: 0 }, now: '2026-12-31T00:00:00.000Z', capacity: 30, pending: [] };
const resolveUtc: ResolveReminderTrigger = ({ date, minutes }) => date + 'T' +
  String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0') + ':00.000Z';
function plan(patch: Record<string, unknown> = {}, resolver = resolveUtc) {
  return planReminderReconciliation({ ...request, ...patch }, resolver);
}
function pending(row: ReminderNotificationRequest, notificationId: string): PendingNotification {
  return { ...row, notificationId };
}
const unrelated: PendingNotification = { owner: 'other', notificationId: 'other' };

test('empty inventory produces canonical account-scoped future requests without money or account name', () => {
  const result = plan();
  assert.equal(result.preferenceRevision, 1);
  assert.deepEqual(result.schedule.map(row => row.triggerAt), ['2027-01-01T09:00:00.000Z', '2027-01-08T09:00:00.000Z']);
  assert.deepEqual(result.schedule.map(row => row.occurrenceKey), [
    '["payment-reminder-v1","card-a","2027-01-08",7,540]',
    '["payment-reminder-v1","card-a","2027-01-08",0,540]',
  ]);
  assert.ok(result.schedule.every(row => row.owner === PAYMENT_REMINDER_NAMESPACE && row.accountId === 'card-a'));
  assert.deepEqual(Object.keys(result.schedule[0]), ['owner', 'accountId', 'occurrenceKey', 'triggerAt']);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.schedule) && result.schedule.every(Object.isFrozen));
  assert.deepEqual(result.cancel, []);
});

test('repeat or restart with actual matching inventory does not schedule twice', () => {
  const inventory = plan().schedule.map((row, index) => pending(row, 'n-' + index));
  const result = plan({ pending: inventory });
  assert.deepEqual(result.retain, ['n-0', 'n-1']);
  assert.deepEqual(result.cancel, []);
  assert.deepEqual(result.schedule, []);
});

test('partial completion or lost schedule response is recovered from actual inventory', () => {
  const desired = plan().schedule;
  const result = plan({ pending: [pending(desired[0], 'observed')] });
  assert.deepEqual(result.retain, ['observed']);
  assert.deepEqual(result.schedule, [desired[1]]);
});

test('duplicates keep one exact occurrence deterministically and cancel only extras', () => {
  const desired = plan().schedule;
  const inventory = [pending(desired[0], 'z-duplicate'), pending(desired[0], 'a-keep'), pending(desired[1], 'b-keep')];
  const result = plan({ pending: inventory });
  assert.deepEqual(result.retain, ['a-keep', 'b-keep']);
  assert.deepEqual(result.cancel, ['z-duplicate']);
  assert.deepEqual(result.schedule, []);
  assert.deepEqual(result, plan({ pending: [...inventory].reverse() }));
});

test('changed due day or rule set cancels obsolete owned requests and preserves other accounts', () => {
  const old = plan().schedule.map((row, index) => pending(row, 'old-' + index));
  const other = plan({ preference: { ...preference, accountId: 'card-b' } }).schedule.map((row, index) => pending(row, 'b-' + index));
  const result = plan({ preference: { ...preference, dueDay: 15, revision: 2, rules: [{ days: 0, minutes: 540 }] },
    pending: [...old, ...other, unrelated] });
  assert.deepEqual(result.cancel, ['old-0', 'old-1']);
  assert.equal(result.schedule.length, 1);
  assert.equal(result.schedule[0].triggerAt, '2027-01-15T09:00:00.000Z');
});

test('same occurrence with a changed absolute trigger is replaced after timezone change', () => {
  const desired = plan().schedule;
  const shifted = (candidate: PaymentReminderCandidate) => candidate.date + 'T03:30:00.000Z';
  const result = plan({ pending: desired.map((row, index) => pending(row, 'old-' + index)) }, shifted);
  assert.deepEqual(result.cancel, ['old-0', 'old-1']);
  assert.deepEqual(result.schedule.map(row => row.occurrenceKey), desired.map(row => row.occurrenceKey));
  assert.ok(result.schedule.every(row => row.triggerAt.endsWith('T03:30:00.000Z')));
});

test('denied or undetermined authoritative permission schedules nothing and cancels only this account', () => {
  const desired = plan().schedule;
  const other = plan({ preference: { ...preference, accountId: 'card-b' } }).schedule[0];
  for (const permission of ['denied', 'undetermined']) {
    const result = plan({ permission, pending: [pending(desired[0], 'a'), pending(other, 'b'), unrelated] },
      () => { throw new Error('Must not resolve when permission is not granted'); });
    assert.equal(result.permission, permission);
    assert.deepEqual(result.cancel, ['a']);
    assert.deepEqual(result.schedule, []);
  }
});

test('explicitly disabled or never configured preferences do not recreate defaults', () => {
  const old = pending(plan().schedule[0], 'old');
  for (const target of [{ ...preference, revision: 2, rules: [] }, { ...preference, revision: 0, rules: null }]) {
    const result = plan({ preference: target, pending: [old] });
    assert.deepEqual(result.cancel, ['old']);
    assert.deepEqual(result.schedule, []);
  }
});

test('allocated capacity keeps earliest resolved occurrences and defers the rest', () => {
  const full = plan({ monthCount: 2 }).schedule;
  const result = plan({ monthCount: 2, capacity: 1, pending: [pending(full[1], 'late')] });
  assert.deepEqual(result.schedule, [full[0]]);
  assert.equal(result.deferred, 3);
  assert.deepEqual(result.cancel, ['late']);
  const zero = plan({ capacity: 0 });
  assert.equal(zero.deferred, 2);
  assert.deepEqual(zero.schedule, []);
});

test('unresolved local time and past absolute time are reported, never scheduled', () => {
  const result = plan({}, candidate => candidate.days === 7 ? null : '2026-12-31T00:00:00.000Z');
  assert.equal(result.unresolved, 1);
  assert.equal(result.expired, 1);
  assert.deepEqual(result.schedule, []);
  assert.throws(() => plan({}, () => '2027-01-08T09:00:00+05:30'));
});

test('invalid ownership, malformed inventory and duplicate native IDs fail closed', () => {
  const owned = pending(plan().schedule[0], 'a');
  for (const rows of [[owned, owned], [{ ...owned, accountId: 'card-b' }],
    [{ ...owned, occurrenceKey: 'not-json' }], [{ ...owned, triggerAt: 'tomorrow' }],
    [{ ...owned, owner: 'unknown' }], [{ ...unrelated, accountId: 'card-a' }],
    [unrelated, { ...owned, notificationId: unrelated.notificationId }], new Array(1)]) {
    assert.throws(() => plan({ pending: rows }));
  }
});

test('invalid revision, permission, capacity or cutoff is not converted into a destructive empty plan', () => {
  for (const patch of [{ permission: null }, { capacity: -1 }, { capacity: 361 }, { now: '2026-12-31' },
    { preference: { ...preference, revision: 0 } }, { preference: { ...preference, rules: null } },
    { preference: { ...preference, revision: -1 } }, { preference: { ...preference, dueDay: 0 } },
    { pending: null }, { firstDueMonth: '2027-13' }]) assert.throws(() => plan(patch));
});
