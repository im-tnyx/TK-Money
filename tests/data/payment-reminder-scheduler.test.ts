import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_REMINDER_RULES, type PaymentReminderCandidate } from '../../src/domain/reminders/payment-reminder';
import { PAYMENT_REMINDER_NAMESPACE, planReminderReconciliation, type NotificationPermission, type PendingNotification,
  type ReminderNotificationRequest, type ReminderSchedulePreference } from '../../src/domain/reminders/notification-reconciliation';
import { createPaymentReminderScheduler, MAX_NOTIFICATION_EFFECTS_PER_RUN, type PaymentReminderSchedulerPort } from '../../src/platform/reminders/payment-reminder-scheduler';

const now = '2026-12-31T00:00:00.000Z';
const after = { date: '2026-12-31', minutes: 0 };
const resolveUtc = ({ date, minutes }: PaymentReminderCandidate) => date + 'T' +
  String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0') + ':00.000Z';
const preference = (accountId = 'card-a'): ReminderSchedulePreference => ({ accountId, dueDay: 8, revision: 1, rules: DEFAULT_REMINDER_RULES });
const desired = (accountId = 'card-a') => planReminderReconciliation({
  preference: preference(accountId), permission: 'granted', firstDueMonth: '2027-01', monthCount: 1,
  after, now, capacity: 30, pending: [],
}, resolveUtc).schedule;
const pending = (request: ReminderNotificationRequest, notificationId: string): PendingNotification => ({ ...request, notificationId });

function fixture(budget = 30) {
  const state = {
    preferences: new Map([['card-a', preference()], ['card-b', preference('card-b')]]),
    permission: 'granted' as NotificationPermission, pending: [] as PendingNotification[],
    calls: [] as string[], observations: 0, nextId: 1,
    observeFault: false, permissionFault: false, scheduleFault: false, cancelFault: false,
    invisibleSchedule: false, invisibleCancel: false, badScheduleIdentity: false,
    afterSchedule: undefined as (() => void) | undefined,
    afterCancel: undefined as (() => void) | undefined,
    requestResult: 'granted' as NotificationPermission,
    resolveTrigger: resolveUtc,
  };
  const port: PaymentReminderSchedulerPort = {
    async observe(id) {
      state.observations++;
      if (state.observeFault) throw new Error('private observation error');
      return { preference: state.preferences.get(id)!, permission: state.permission,
        firstDueMonth: '2027-01', monthCount: 1, after, now, pending: [...state.pending], resolveTrigger: state.resolveTrigger };
    },
    async readPermission() { if (state.permissionFault) throw new Error('private permission error'); return state.permission; },
    async requestPermission() { state.calls.push('prompt'); state.permission = state.requestResult; },
    async schedule(request) {
      const id = 'new-' + state.nextId++;
      state.calls.push('schedule:' + request.occurrenceKey);
      if (!state.invisibleSchedule) state.pending.push(pending(request, id));
      state.afterSchedule?.();
      if (state.scheduleFault) throw new Error('private schedule error');
      return state.badScheduleIdentity ? 'wrong-id' : id;
    },
    async cancel(id) {
      state.calls.push('cancel:' + id);
      if (!state.invisibleCancel) state.pending = state.pending.filter(row => row.notificationId !== id);
      state.afterCancel?.();
      if (state.cancelFault) throw new Error('private cancel error');
    },
  };
  return { state, port, scheduler: createPaymentReminderScheduler(port, budget) };
}

test('scheduler executes missing requests, verifies each against fresh inventory, and restart retains exact occurrences', async () => {
  const { state, port, scheduler } = fixture();
  const result = await scheduler.reconcile('card-a');
  assert.deepEqual(result, { status: 'reconciled', accountId: 'card-a', preferenceRevision: 1, permission: 'granted',
    retained: 2, scheduled: 2, cancelled: 0, deferred: 0, unresolved: 0, expired: 0 });
  assert.equal(state.observations, 3);
  assert.deepEqual(state.pending.map(row => row.notificationId), ['new-1', 'new-2']);
  const restarted = createPaymentReminderScheduler(port, 30);
  const again = await restarted.reconcile('card-a');
  assert.equal(again.status, 'reconciled');
  assert.equal(again.scheduled, 0);
  assert.equal(state.calls.length, 2);
  assert.ok(Object.isFrozen(result));
});

test('cancel obsolete and duplicate owned requests before scheduling; foreign requests remain untouched', async () => {
  const { state, scheduler } = fixture();
  const [a, b] = desired();
  state.pending = [pending(a, 'keep'), pending(a, 'z-duplicate'),
    pending({ ...b, triggerAt: '2027-01-08T03:30:00.000Z' }, 'old-time'),
    pending(desired('card-b')[0], 'foreign-card'), { owner: 'other', notificationId: 'unrelated' }];
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'reconciled');
  assert.deepEqual(state.calls, ['cancel:old-time', 'cancel:z-duplicate', 'schedule:' + b.occurrenceKey]);
  assert.ok(state.pending.some(row => row.notificationId === 'foreign-card'));
  assert.ok(state.pending.some(row => row.notificationId === 'unrelated'));
  assert.equal(result.cancelled, 2);
});

test('permission is never requested implicitly; authoritative denial cleans up owned rows only', async () => {
  const { state, scheduler } = fixture();
  state.permission = 'denied';
  state.pending = [pending(desired()[0], 'owned'), pending(desired('card-b')[0], 'foreign')];
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'permission-denied');
  assert.deepEqual(state.calls, ['cancel:owned']);
  assert.deepEqual(state.pending.map(row => row.notificationId), ['foreign']);
  state.permission = 'undetermined';
  assert.equal((await scheduler.reconcile('card-a')).status, 'permission-required');
  assert.deepEqual(state.calls, ['cancel:owned']);
});

test('explicit permission action observes the final result, avoids repeat prompt when granted and schedules nothing', async () => {
  const { state, scheduler } = fixture();
  state.permission = 'undetermined';
  assert.deepEqual(await scheduler.requestPermission(), { status: 'observed', permission: 'granted' });
  assert.deepEqual(await scheduler.requestPermission(), { status: 'observed', permission: 'granted' });
  assert.deepEqual(state.calls, ['prompt']);
  assert.deepEqual(state.pending, []);
  state.permission = 'denied'; state.requestResult = 'denied';
  assert.deepEqual(await scheduler.requestPermission(), { status: 'observed', permission: 'denied' });
  state.permissionFault = true;
  assert.deepEqual(await scheduler.requestPermission(), { status: 'retry-required' });
});

test('lost schedule response stops immediately and restart uses actual inventory without duplicate effects', async () => {
  const { state, port, scheduler } = fixture();
  state.scheduleFault = true;
  assert.deepEqual(await scheduler.reconcile('card-a'), {
    status: 'retry-required', accountId: 'card-a', reason: 'effect', scheduled: 0, cancelled: 0,
  });
  assert.equal(state.pending.length, 1);
  assert.equal(state.calls.length, 1);
  state.scheduleFault = false;
  const restarted = createPaymentReminderScheduler(port, 30);
  assert.equal((await restarted.reconcile('card-a')).status, 'reconciled');
  assert.equal(state.pending.length, 2);
  assert.equal(state.calls.length, 2);
});

test('lost cancellation response is not blindly replayed', async () => {
  const { state, scheduler } = fixture();
  state.pending = [pending(desired()[0], 'stale')];
  state.preferences.set('card-a', { ...preference(), revision: 2, rules: [] });
  state.cancelFault = true;
  assert.equal((await scheduler.reconcile('card-a')).status, 'retry-required');
  assert.deepEqual(state.pending, []);
  state.cancelFault = false;
  assert.equal((await scheduler.reconcile('card-a')).status, 'reconciled');
  assert.deepEqual(state.calls, ['cancel:stale']);
});

test('acknowledgement without observable scheduling or cancellation progress stops before another effect', async () => {
  const schedule = fixture();
  schedule.state.invisibleSchedule = true;
  const a = await schedule.scheduler.reconcile('card-a');
  assert.equal(a.status, 'retry-required');
  if (a.status === 'retry-required') assert.equal(a.reason, 'verification');
  assert.equal(schedule.state.calls.length, 1);
  const cancel = fixture();
  cancel.state.invisibleCancel = true;
  cancel.state.pending = [pending(desired()[0], 'stale')];
  cancel.state.preferences.set('card-a', { ...preference(), revision: 2, rules: [] });
  const b = await cancel.scheduler.reconcile('card-a');
  assert.equal(b.status, 'retry-required');
  if (b.status === 'retry-required') assert.equal(b.reason, 'verification');
  assert.deepEqual(cancel.state.calls, ['cancel:stale']);
});

test('wrong returned native identity cannot confirm a schedule', async () => {
  const { state, scheduler } = fixture();
  state.badScheduleIdentity = true;
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'retry-required');
  if (result.status === 'retry-required') assert.equal(result.reason, 'verification');
  assert.equal(state.calls.length, 1);
});

test('failed and malformed observations never become empty inventories or destructive plans', async () => {
  const { state, scheduler } = fixture();
  state.observeFault = true;
  assert.deepEqual(await scheduler.reconcile('card-a'), {
    status: 'retry-required', accountId: 'card-a', reason: 'observation', scheduled: 0, cancelled: 0,
  });
  state.observeFault = false;
  const row = pending(desired()[0], 'duplicate-id');
  state.pending = [row, row];
  assert.equal((await scheduler.reconcile('card-a')).status, 'retry-required');
  state.pending = [];
  state.preferences.set('card-a', preference('card-b'));
  assert.equal((await scheduler.reconcile('card-a')).status, 'retry-required');
  assert.deepEqual(state.calls, []);
});

test('readback failure after acknowledged effect stops and later observation repairs missing work', async () => {
  const { state, scheduler } = fixture();
  state.afterSchedule = () => { state.observeFault = true; };
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'retry-required');
  if (result.status === 'retry-required') assert.equal(result.reason, 'verification');
  assert.equal(state.calls.length, 1);
  state.observeFault = false; state.afterSchedule = undefined;
  assert.equal((await scheduler.reconcile('card-a')).status, 'reconciled');
  assert.equal(state.calls.length, 2);
});

test('changed due-day preference and revision are re-read between effects, never replay stale remaining requests', async () => {
  const { state, scheduler } = fixture();
  state.afterSchedule = () => {
    state.afterSchedule = undefined;
    state.preferences.set('card-a', { ...preference(), dueDay: 15, revision: 2, rules: [{ days: 0, minutes: 540 }] });
  };
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'reconciled');
  if (result.status !== 'retry-required') assert.equal(result.preferenceRevision, 2);
  assert.equal(state.pending.length, 1);
  assert.deepEqual(state.calls, ['schedule:' + desired()[0].occurrenceKey, 'cancel:new-1',
    'schedule:["payment-reminder-v1","card-a","2027-01-15",0,540]']);
});

test('permission revocation between effects removes the owned request and stops new scheduling', async () => {
  const { state, scheduler } = fixture();
  state.afterSchedule = () => { state.permission = 'denied'; };
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'permission-denied');
  assert.deepEqual(state.calls, ['schedule:' + desired()[0].occurrenceKey, 'cancel:new-1']);
  assert.deepEqual(state.pending, []);
});

test('one serialized owner respects device-wide allocated budget across concurrent account requests', async () => {
  const { state, scheduler } = fixture(2);
  state.pending = [{ owner: 'other', notificationId: 'unrelated' }];
  const [a, b] = await Promise.all([scheduler.reconcile('card-a'), scheduler.reconcile('card-b')]);
  assert.equal(a.status, 'incomplete');
  assert.equal(b.status, 'incomplete');
  if (a.status !== 'retry-required') assert.equal(a.deferred, 1);
  if (b.status !== 'retry-required') assert.equal(b.deferred, 2);
  assert.equal(state.pending.length, 2);
  assert.equal(state.calls.length, 1);
  assert.ok(state.pending.some(row => row.notificationId === 'unrelated'));
});

test('bounded execution leaves explicit retry when more work remains; later call continues from actual inventory', async () => {
  const { state, scheduler } = fixture();
  state.preferences.set('card-a', { ...preference(), revision: 2, rules: [] });
  state.pending = Array.from({ length: MAX_NOTIFICATION_EFFECTS_PER_RUN + 1 }, (_, index) => pending(desired()[0], 'old-' + index));
  const result = await scheduler.reconcile('card-a');
  assert.equal(result.status, 'retry-required');
  if (result.status === 'retry-required') assert.equal(result.reason, 'work-limit');
  assert.equal(result.cancelled, MAX_NOTIFICATION_EFFECTS_PER_RUN);
  assert.equal(state.pending.length, 1);
  assert.equal((await scheduler.reconcile('card-a')).status, 'reconciled');
  assert.equal(state.pending.length, 0);
});

test('invalid budgets and target identities are rejected before effects', () => {
  const { state, port, scheduler } = fixture();
  for (const budget of [-1, 1.5, Infinity, 361]) assert.throws(() => createPaymentReminderScheduler(port, budget));
  for (const accountId of ['', ' card-a', null, 1]) assert.throws(() => scheduler.reconcile(accountId));
  assert.deepEqual(state.calls, []);
});
