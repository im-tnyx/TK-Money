import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_REMINDER_RULES, planMonthlyReminders } from '../../src/domain/reminders/payment-reminder';
import { planReminderReconciliation, type PendingNotification, type ReminderNotificationRequest } from '../../src/domain/reminders/notification-reconciliation';
import { captureDeviceReminderClock, createDeviceReminderContextReader } from '../../src/platform/reminders/device-reminder-context';
import { createPaymentReminderScheduler } from '../../src/platform/reminders/payment-reminder-scheduler';

// Node supports changing TZ in this isolated test process. Restore it even
// after failure. No production code mutates TZ; tests are sequential.
async function withZone<T>(zone: string, run: () => T | Promise<T>): Promise<T> {
  const original = process.env.TZ;
  process.env.TZ = zone;
  try { return await run(); }
  finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
}
const clock = (now = '2026-12-31T00:00:00.000Z') => captureDeviceReminderClock(now, 2);
const preference = { accountId: 'card-a', dueDay: 8, revision: 1, rules: DEFAULT_REMINDER_RULES };
const resolve = (date: string, minutes: number) => clock().resolveTrigger({ date, minutes });

test('device clock uses local civil date rather than UTC month and keeps exact now', async () => withZone('Asia/Kolkata', () => {
  const snapshot = clock('2026-12-31T20:00:45.125Z');
  assert.equal(snapshot.now, '2026-12-31T20:00:45.125Z');
  assert.deepEqual(snapshot.after, { date: '2027-01-01', minutes: 90 });
  assert.equal(snapshot.firstDueMonth, '2027-01');
  assert.equal(snapshot.monthCount, 2);
  assert.ok(Object.isFrozen(snapshot) && Object.isFrozen(snapshot.after));
  const candidate = planMonthlyReminders({ accountId: 'card-a', dueDay: 8, rules: DEFAULT_REMINDER_RULES,
    firstDueMonth: snapshot.firstDueMonth, monthCount: snapshot.monthCount, after: snapshot.after })[0];
  assert.equal(candidate.date, '2027-01-01');
  assert.equal(snapshot.resolveTrigger(candidate), '2027-01-01T03:30:00.000Z');
}));

test('negative and maximum positive offsets can cross day and year boundaries', async () => {
  await withZone('America/Los_Angeles', () => {
    const snapshot = clock('2027-01-01T01:00:00.000Z');
    assert.deepEqual(snapshot.after, { date: '2026-12-31', minutes: 1020 });
    assert.equal(snapshot.firstDueMonth, '2026-12');
    assert.equal(snapshot.resolveTrigger({ date: '2026-12-31', minutes: 1260 }), '2027-01-01T05:00:00.000Z');
  });
  await withZone('Pacific/Kiritimati', () => {
    assert.equal(resolve('2027-01-01', 540), '2026-12-31T19:00:00.000Z');
  });
});

test('quarter-hour timezone offset is preserved without rounding', async () => withZone('Asia/Kathmandu', () => {
  assert.equal(resolve('2027-01-08', 540), '2027-01-08T03:15:00.000Z');
}));

test('spring DST gap is unresolved and valid surrounding civil minutes round trip', async () => withZone('America/New_York', () => {
  assert.equal(resolve('2027-03-14', 90), '2027-03-14T06:30:00.000Z');
  assert.equal(resolve('2027-03-14', 150), null);
  assert.equal(resolve('2027-03-14', 210), '2027-03-14T07:30:00.000Z');
}));

test('fall DST overlap is unresolved, never silently chooses the earlier or later instant', async () => withZone('America/New_York', () => {
  assert.equal(resolve('2027-11-07', 30), '2027-11-07T04:30:00.000Z');
  assert.equal(resolve('2027-11-07', 90), null);
  assert.equal(resolve('2027-11-07', 150), '2027-11-07T07:30:00.000Z');
}));

test('half-hour DST transitions and a completely skipped local calendar date are unresolved', async () => {
  await withZone('Australia/Lord_Howe', () => {
    assert.equal(resolve('2027-10-03', 135), null);
    assert.equal(resolve('2027-10-03', 150), '2027-10-02T15:30:00.000Z');
    assert.equal(resolve('2027-04-04', 105), null);
  });
  await withZone('Pacific/Apia', () => {
    const snapshot = clock('2011-12-29T00:00:00.000Z');
    assert.equal(snapshot.resolveTrigger({ date: '2011-12-30', minutes: 540 }), null);
    assert.equal(snapshot.resolveTrigger({ date: '2011-12-31', minutes: 540 }), '2011-12-30T19:00:00.000Z');
  });
});

test('detected timezone change invalidates an existing observation even for a cached occurrence', async () => withZone('UTC', () => {
  const snapshot = clock();
  const candidate = { date: '2027-01-08', minutes: 540 };
  assert.equal(snapshot.resolveTrigger(candidate), '2027-01-08T09:00:00.000Z');
  process.env.TZ = 'Asia/Kolkata';
  assert.throws(() => snapshot.resolveTrigger(candidate), /timezone changed/);
  assert.equal(clock().resolveTrigger(candidate), '2027-01-08T03:30:00.000Z');
}));

test('current-minute cutoff and future due-month leads are handled by the existing planner', async () => withZone('Asia/Kolkata', () => {
  const snapshot = clock('2027-01-08T03:30:42.000Z');
  const candidates = planMonthlyReminders({ accountId: 'card-a', dueDay: 1, rules: DEFAULT_REMINDER_RULES,
    firstDueMonth: snapshot.firstDueMonth, monthCount: snapshot.monthCount, after: snapshot.after });
  assert.deepEqual(candidates.map(row => row.date), ['2027-01-25', '2027-02-01']);
  assert.ok(candidates.every(row => snapshot.resolveTrigger(row)! > snapshot.now));
  const sameMinute = planMonthlyReminders({ accountId: 'card-a', dueDay: 8, rules: DEFAULT_REMINDER_RULES,
    firstDueMonth: snapshot.firstDueMonth, monthCount: snapshot.monthCount, after: snapshot.after });
  assert.ok(sameMinute.every(row => row.preferredDueDate !== '2027-01-08'));
}));

test('invalid clock, horizon and civil time inputs cannot silently normalize', async () => withZone('UTC', () => {
  for (const value of [null, '2027-02-29T00:00:00.000Z', '2027-01-01T00:00:00+05:30', '2027-01-01T00:00:00Z']) {
    assert.throws(() => captureDeviceReminderClock(value, 2));
  }
  for (const horizon of [0, 1, 2.5, 13, '2', Infinity]) assert.throws(() => captureDeviceReminderClock('2027-01-01T00:00:00.000Z', horizon));
  assert.throws(() => captureDeviceReminderClock('9999-12-01T00:00:00.000Z', 2));
  const snapshot = clock();
  for (const candidate of [{ date: '2027-02-29', minutes: 540 }, { date: '2027-01-08', minutes: -1 },
    { date: '2027-01-08', minutes: 1440 }, { date: '2027-01-08', minutes: 1.5 }]) {
    assert.throws(() => snapshot.resolveTrigger(candidate));
  }
}));

test('context reader uses verified fresh preferences and one clock per observation; construction is inert', async () => withZone('Asia/Kolkata', async () => {
  let reads = 0, clocks = 0, now = '2026-12-31T20:00:00.000Z';
  const reader = createDeviceReminderContextReader(async accountId => {
    reads++;
    return { ...preference, accountId };
  }, 2, () => { clocks++; return now; });
  assert.equal(reads + clocks, 0);
  const first = await reader('card-a');
  assert.equal(first.preference.accountId, 'card-a');
  assert.equal(first.firstDueMonth, '2027-01');
  assert.equal(first.resolveTrigger({ ...planMonthlyReminders({ accountId: 'card-a', dueDay: 8, rules: DEFAULT_REMINDER_RULES,
    firstDueMonth: first.firstDueMonth, monthCount: first.monthCount, after: first.after })[0] }), '2027-01-01T03:30:00.000Z');
  now = '2027-01-31T20:00:00.000Z';
  assert.equal((await reader('card-b')).firstDueMonth, '2027-02');
  assert.equal(reads, 2); assert.equal(clocks, 2);
  const bad = createDeviceReminderContextReader(async () => preference, 2, () => { throw new Error('must not read clock'); });
  await assert.rejects(bad('card-b'), /Unexpected reminder preference/);
  await assert.rejects(reader(''));
}));

test('fresh timezone observation replaces absolute triggers while occurrence identities stay stable', async () => withZone('UTC', async () => {
  const reader = createDeviceReminderContextReader(async () => preference, 2, () => '2027-01-01T00:00:00.000Z');
  const project = async (pending: readonly PendingNotification[]) => {
    const { resolveTrigger, ...input } = await reader('card-a');
    return planReminderReconciliation({ ...input, pending, permission: 'granted', capacity: 30 }, resolveTrigger);
  };
  const first = await project([]);
  const pending = first.schedule.map((row, index) => ({ ...row, notificationId: 'old-' + index }));
  process.env.TZ = 'Asia/Kolkata';
  const changed = await project(pending);
  assert.equal(changed.cancel.length, 4);
  assert.equal(changed.schedule.length, 4);
  assert.deepEqual(changed.schedule.map(row => row.occurrenceKey), first.schedule.map(row => row.occurrenceKey));
  assert.ok(changed.schedule.every(row => row.triggerAt.endsWith('T03:30:00.000Z')));
  assert.ok(first.schedule.every(row => row.triggerAt.endsWith('T09:00:00.000Z')));
}));

test('serialized scheduler reobserves changed timezone and replaces only owned requests', async () => withZone('UTC', async () => {
  const pending: PendingNotification[] = [{ owner: 'other', notificationId: 'foreign' }];
  const calls: string[] = [];
  let nextId = 0;
  const reader = createDeviceReminderContextReader(async () => preference, 2, () => '2027-01-01T00:00:00.000Z');
  const scheduler = createPaymentReminderScheduler({
    async observe(id) { return { ...await reader(id), pending: [...pending], permission: 'granted' }; },
    async readPermission() { return 'granted'; },
    async requestPermission() { throw new Error('Unexpected permission prompt'); },
    async schedule(request: ReminderNotificationRequest) {
      const notificationId = 'native-' + (++nextId);
      pending.push({ ...request, notificationId });
      calls.push('schedule:' + request.triggerAt);
      return notificationId;
    },
    async cancel(id) {
      const index = pending.findIndex(row => row.notificationId === id);
      if (index < 0) throw new Error('Unknown notification');
      pending.splice(index, 1);
      calls.push('cancel:' + id);
    },
  }, 30);
  const first = await scheduler.reconcile('card-a');
  assert.equal(first.status, 'reconciled');
  assert.equal(first.retained, 4);
  calls.length = 0;
  process.env.TZ = 'Asia/Kolkata';
  const changed = await scheduler.reconcile('card-a');
  assert.equal(changed.status, 'reconciled');
  assert.equal(changed.cancelled, 4);
  assert.equal(changed.scheduled, 4);
  assert.ok(calls.slice(0, 4).every(call => call.startsWith('cancel:')));
  assert.ok(calls.slice(4).every(call => call.endsWith('T03:30:00.000Z')));
  assert.deepEqual(pending[0], { owner: 'other', notificationId: 'foreign' });
  calls.length = 0;
  assert.equal((await scheduler.reconcile('card-a')).status, 'reconciled');
  assert.deepEqual(calls, []);
}));
