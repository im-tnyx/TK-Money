import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_REMINDER_RULES, type PaymentReminderCandidate } from '../../src/domain/reminders/payment-reminder';
import { planReminderReconciliation, type ReminderNotificationRequest } from '../../src/domain/reminders/notification-reconciliation';
import { createPaymentReminderScheduler } from '../../src/platform/reminders/payment-reminder-scheduler';
import { createExpoPaymentReminderPort, decodeExpoReminderInventory, PAYMENT_REMINDER_CHANNEL, PAYMENT_REMINDER_DATA_KEY,
  type ExpoReminderApi, type ExpoReminderInput, type ExpoReminderTrigger } from '../../src/platform/reminders/expo-payment-reminder-port';

const now = '2026-12-31T00:00:00.000Z';
const context = (accountId = 'card-a') => ({
  preference: { accountId, dueDay: 8, revision: 1, rules: DEFAULT_REMINDER_RULES },
  firstDueMonth: '2027-01', monthCount: 1, after: { date: '2026-12-31', minutes: 0 }, now,
  resolveTrigger: ({ date, minutes }: PaymentReminderCandidate) => date + 'T' +
    String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0') + ':00.000Z',
});
const { resolveTrigger, ...planInput } = context();
const desired = planReminderReconciliation({ ...planInput, permission: 'granted', capacity: 30, pending: [] }, resolveTrigger).schedule;
const nativeAndroid = (request: ReminderNotificationRequest, identifier = 'native-a') => ({
  identifier, content: { data: { [PAYMENT_REMINDER_DATA_KEY]: request } },
  trigger: { type: 'date', repeats: false, channelId: PAYMENT_REMINDER_CHANNEL, delivery: 'bestEffort', value: Date.parse(request.triggerAt) },
});
const nativeIos = (request: ReminderNotificationRequest, identifier = 'native-i') => ({
  identifier, content: { data: { [PAYMENT_REMINDER_DATA_KEY]: request } },
  trigger: { type: 'calendar', repeats: false, dateComponents: {
    calendar: 'iso8601', timeZone: 'GMT', year: Number(request.triggerAt.slice(0, 4)), month: Number(request.triggerAt.slice(5, 7)),
    day: Number(request.triggerAt.slice(8, 10)), hour: Number(request.triggerAt.slice(11, 13)),
    minute: Number(request.triggerAt.slice(14, 16)), second: Number(request.triggerAt.slice(17, 19)), isLeapMonth: false,
  } },
});
const foreign = { identifier: 'foreign', content: { data: { feature: 'other' } }, trigger: null };

function fixture(platform: 'android' | 'ios') {
  const state = {
    permission: { status: 'granted', granted: true, canAskAgain: true, ios: { status: 2 } },
    channel: { id: PAYMENT_REMINDER_CHANNEL, importance: 5 } as { id: string; importance: number } | null,
    rows: [] as unknown[], calls: [] as string[], inputs: [] as ExpoReminderInput[],
    nextId: 1, nextTriggerOverride: undefined as number | null | undefined, now,
    lostResponse: false, listFault: false,
  };
  function timestamp(trigger: ExpoReminderTrigger) {
    if (trigger.type === 'date') return trigger.date;
    const pad = (value: number) => String(value).padStart(2, '0');
    return Date.parse(String(trigger.year).padStart(4, '0') + '-' + pad(trigger.month) + '-' + pad(trigger.day) +
      'T' + pad(trigger.hour) + ':' + pad(trigger.minute) + ':' + pad(trigger.second) + '.000Z');
  }
  const api: ExpoReminderApi = {
    async getPermissionsAsync() { return state.permission; },
    async requestPermissionsAsync() { state.calls.push('prompt'); state.permission = { status: 'granted', granted: true, canAskAgain: true, ios: { status: 2 } }; return state.permission; },
    async getNotificationChannelAsync() { state.calls.push('read-channel'); return state.channel; },
    async setNotificationChannelAsync(id, config) { state.calls.push('create-channel'); state.channel = { id, importance: config.importance }; return state.channel; },
    async getAllScheduledNotificationsAsync() { if (state.listFault) throw new Error('native list failure'); return [...state.rows]; },
    async getNextTriggerDateAsync(trigger) { return state.nextTriggerOverride === undefined ? timestamp(trigger) : state.nextTriggerOverride; },
    async scheduleNotificationAsync(input) {
      const id = 'native-' + state.nextId++;
      state.inputs.push(input); state.calls.push('schedule');
      const data = input.content.data[PAYMENT_REMINDER_DATA_KEY];
      state.rows.push(platform === 'android' ? nativeAndroid(data, id) : nativeIos(data, id));
      if (state.lostResponse) throw new Error('lost native response');
      return id;
    },
    async cancelScheduledNotificationAsync(id) {
      state.calls.push('cancel:' + id);
      state.rows = state.rows.filter(row => (row as { identifier: string }).identifier !== id);
    },
  };
  const port = createExpoPaymentReminderPort(api, platform, async id => context(id), () => state.now);
  return { state, api, port };
}

test('construction has no native effects; Android and iOS readback independently verify actual one-shot trigger', async () => {
  for (const platform of ['android', 'ios'] as const) {
    const { state, port } = fixture(platform);
    assert.deepEqual(state.calls, []);
    state.rows = [platform === 'android' ? nativeAndroid(desired[0]) : nativeIos(desired[0]), foreign];
    const observation = await port.observe('card-a');
    assert.equal(observation.permission, 'granted');
    assert.equal(observation.pending.length, 2);
    assert.deepEqual(observation.pending[0], { ...desired[0], notificationId: platform === 'android' ? 'native-a' : 'native-i' });
    assert.deepEqual(observation.pending[1], { owner: 'other', notificationId: 'foreign' });
    assert.ok(Object.isFrozen(observation.pending));
  }
});

test('Android schedules SDK date input, explicit best effort and generic private content', async () => {
  const { state, port } = fixture('android');
  assert.equal(await port.schedule(desired[0]), 'native-1');
  assert.deepEqual(state.inputs[0].trigger, { type: 'date', date: Date.parse(desired[0].triggerAt),
    channelId: PAYMENT_REMINDER_CHANNEL, delivery: 'bestEffort' });
  assert.deepEqual(state.inputs[0].content, { title: 'Payment reminder', body: 'Check your payment schedule in TK Money.',
    data: { [PAYMENT_REMINDER_DATA_KEY]: desired[0] } });
  assert.equal(await port.schedule(desired[0]), 'native-1');
  assert.equal(state.inputs.length, 1);
});

test('iOS schedules explicit UTC calendar components, not a time-interval DATE input', async () => {
  const { state, port } = fixture('ios');
  await port.schedule(desired[0]);
  assert.deepEqual(state.inputs[0].trigger, { type: 'calendar', timezone: 'UTC', repeats: false,
    year: 2027, month: 1, day: 1, hour: 9, minute: 0, second: 0 });
  assert.deepEqual(state.calls, ['schedule']);
  assert.equal((await port.observe('card-a')).pending.length, 1);
});

test('Android missing channel is not silently created or treated as granted', async () => {
  const { state, port } = fixture('android');
  state.channel = null;
  assert.equal(await port.readPermission(), 'undetermined');
  await assert.rejects(port.schedule(desired[0]));
  assert.ok(!state.calls.includes('create-channel') && !state.calls.includes('prompt'));
  await port.requestPermission();
  assert.equal(await port.readPermission(), 'granted');
  assert.deepEqual(state.channel, { id: PAYMENT_REMINDER_CHANNEL, importance: 5 });
  assert.equal(state.calls.filter(call => call === 'create-channel').length, 1);
});

test('explicit Android permission action creates channel before prompting, never overrides a blocked channel', async () => {
  const { state, port } = fixture('android');
  state.permission = { ...state.permission, status: 'undetermined', granted: false };
  state.channel = null;
  await port.requestPermission();
  assert.deepEqual(state.calls, ['read-channel', 'create-channel', 'prompt']);
  state.channel = { id: PAYMENT_REMINDER_CHANNEL, importance: 2 };
  assert.equal(await port.readPermission(), 'denied');
  await port.requestPermission();
  assert.equal(state.calls.filter(call => call === 'prompt').length, 1);
  await assert.rejects(port.schedule(desired[0]));
});

test('iOS permission distinguishes provisional, denied, not determined and unsupported ephemeral; no Android channel calls', async () => {
  const { state, port } = fixture('ios');
  for (const [status, expected] of [[0, 'undetermined'], [1, 'denied'], [2, 'granted'], [3, 'granted'], [4, 'denied']] as const) {
    state.permission = { ...state.permission, ios: { status } };
    assert.equal(await port.readPermission(), expected);
  }
  state.permission = { ...state.permission, ios: { status: 1 }, canAskAgain: false };
  await port.requestPermission();
  assert.deepEqual(state.calls, []);
  state.permission = { ...state.permission, ios: { status: 0 }, canAskAgain: true };
  await port.requestPermission();
  assert.deepEqual(state.calls, ['prompt']);
});

test('malformed or contradictory permissions and channel identities fail closed', async () => {
  const a = fixture('android');
  a.state.permission = { ...a.state.permission, granted: false };
  await assert.rejects(a.port.readPermission());
  a.state.permission.granted = true;
  a.state.channel = { id: 'other', importance: 5 };
  await assert.rejects(a.port.readPermission());
  const i = fixture('ios');
  i.state.permission.ios.status = 9;
  await assert.rejects(i.port.readPermission());
  assert.equal(a.state.inputs.length, 0);
});

test('tagged malformed inventory is not reclassified as foreign; mismatched Android trigger and duplicate ID reject', () => {
  const row = nativeAndroid(desired[0]);
  for (const rows of [[row, row], [{ ...row, trigger: { ...row.trigger, value: row.trigger.value + 1000 } }],
    [{ ...row, trigger: { ...row.trigger, channelId: 'other' } }],
    [{ ...row, trigger: { ...row.trigger, repeats: true } }],
    [{ ...row, content: { data: { [PAYMENT_REMINDER_DATA_KEY]: null } } }], null]) {
    assert.throws(() => decodeExpoReminderInventory('android', rows));
  }
});

test('iOS interval, implicit timezone, extra calendar constraints and inconsistent dates cannot prove native instant', () => {
  const row = nativeIos(desired[0]);
  for (const trigger of [{ type: 'timeInterval', repeats: false, seconds: 100 },
    { ...row.trigger, dateComponents: { ...row.trigger.dateComponents, timeZone: null } },
    { ...row.trigger, dateComponents: { ...row.trigger.dateComponents, weekday: 1 } },
    { ...row.trigger, dateComponents: { ...row.trigger.dateComponents, month: 2, day: 31 } },
    { ...row.trigger, dateComponents: { ...row.trigger.dateComponents, minute: 1 } }]) {
    assert.throws(() => decodeExpoReminderInventory('ios', [{ ...row, trigger }]));
  }
});

test('native next-date mismatch, expired time and inventory failure prevent schedule effects', async () => {
  const { state, port } = fixture('android');
  state.nextTriggerOverride = null;
  await assert.rejects(port.schedule(desired[0]));
  state.nextTriggerOverride = Date.parse(desired[0].triggerAt) + 1000;
  await assert.rejects(port.schedule(desired[0]));
  state.nextTriggerOverride = undefined;
  state.now = desired[0].triggerAt;
  await assert.rejects(port.schedule(desired[0]));
  state.now = now; state.listFault = true;
  await assert.rejects(port.schedule(desired[0]));
  assert.equal(state.inputs.length, 0);
});

test('duplicate or changed occurrence must reconcile; cancellation re-reads ownership and never cancels foreign', async () => {
  const { state, port } = fixture('android');
  state.rows = [nativeAndroid(desired[0], 'a'), nativeAndroid(desired[0], 'b'), foreign];
  await assert.rejects(port.schedule(desired[0]));
  await assert.rejects(port.cancel('foreign'));
  await port.cancel('b');
  await port.cancel('b');
  assert.deepEqual(state.rows, [nativeAndroid(desired[0], 'a'), foreign]);
  assert.equal(state.calls.filter(call => call === 'cancel:b').length, 1);
  assert.ok(!state.calls.includes('cancel:foreign'));
});

test('real scheduler boundary recovers from lost native schedule response using inventory on next invocation', async () => {
  for (const platform of ['android', 'ios'] as const) {
    const { state, port } = fixture(platform);
    const scheduler = createPaymentReminderScheduler(port, 30);
    state.lostResponse = true;
    assert.equal((await scheduler.reconcile('card-a')).status, 'retry-required');
    assert.equal(state.rows.length, 1);
    state.lostResponse = false;
    const restarted = createPaymentReminderScheduler(port, 30);
    const result = await restarted.reconcile('card-a');
    assert.equal(result.status, 'reconciled');
    assert.equal(result.retained, 2);
    assert.equal(state.inputs.length, 2);
  }
});
