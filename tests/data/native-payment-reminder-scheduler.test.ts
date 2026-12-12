import { resolveV10RuntimeAdmission, V10_EXPO_GO_PREVIEW_MARKER } from '../../src/platform/accounts/v10-runtime-admission';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import type { NotificationChannelInput, NotificationPermissionsRequest, NotificationRequestInput,
  SchedulableNotificationTriggerInput } from 'expo-notifications';
import { assertLocalNotificationCapabilities, createLocalExpoReminderApi, createSyntheticNativePaymentReminderScheduler,
  type LocalExpoNotificationSdk } from '../../src/platform/reminders/native-payment-reminder-scheduler';
import { PAYMENT_REMINDER_CHANNEL, PAYMENT_REMINDER_DATA_KEY, type ExpoReminderTrigger } from '../../src/platform/reminders/expo-payment-reminder-port';

const root = process.cwd();
const date: ExpoReminderTrigger = { type: 'date', date: Date.parse('2027-01-08T09:00:00.000Z'),
  channelId: PAYMENT_REMINDER_CHANNEL, delivery: 'bestEffort' };
const calendar: ExpoReminderTrigger = { type: 'calendar', timezone: 'UTC', repeats: false,
  year: 2027, month: 1, day: 8, hour: 9, minute: 0, second: 0 };
const content = { title: 'Payment reminder', body: 'Check your payment schedule in TK Money.', data: {
  [PAYMENT_REMINDER_DATA_KEY]: { owner: 'payment-reminder-v1' as const, accountId: 'card-a',
    occurrenceKey: '["payment-reminder-v1","card-a","2027-01-08",0,540]', triggerAt: '2027-01-08T09:00:00.000Z' },
} };

function fixture() {
  const state = { loads: 0, failLoad: false, calls: [] as string[],
    permissions: [] as (NotificationPermissionsRequest | undefined)[],
    channels: [] as NotificationChannelInput[], triggers: [] as SchedulableNotificationTriggerInput[],
    requests: [] as NotificationRequestInput[], inventory: [{ identifier: 'observed-native' }] };
  const sdk: LocalExpoNotificationSdk = {
    // Synthetic enum members only; the real loader uses the installed enum exports.
    dateType: 'date' as LocalExpoNotificationSdk['dateType'],
    calendarType: 'calendar' as LocalExpoNotificationSdk['calendarType'],
    defaultImportance: 5,
    async getPermissionsAsync() { state.calls.push('permissions'); return { status: 'granted' }; },
    async requestPermissionsAsync(options) { state.calls.push('prompt'); state.permissions.push(options); return {}; },
    async getNotificationChannelAsync(id) { state.calls.push('channel:' + id); return null; },
    async setNotificationChannelAsync(id, channel) { state.calls.push('set:' + id); state.channels.push(channel); return {}; },
    async getAllScheduledNotificationsAsync() { state.calls.push('inventory'); return state.inventory; },
    async getNextTriggerDateAsync(trigger) { state.triggers.push(trigger); return Date.parse(content.data[PAYMENT_REMINDER_DATA_KEY].triggerAt); },
    async scheduleNotificationAsync(input) { state.requests.push(input); return 'scheduled-native'; },
    async cancelScheduledNotificationAsync(id) { state.calls.push('cancel:' + id); },
  };
  const api = createLocalExpoReminderApi(async () => {
    state.loads++;
    if (state.failLoad) throw new Error('synthetic import failure');
    return sdk;
  });
  return { state, api, sdk };
}

test('local SDK construction is side-effect free; concurrent first reads share a single module load', async () => {
  const { state, api } = fixture();
  assert.equal(state.loads, 0);
  assert.deepEqual(state.calls, []);
  const [permission, inventory] = await Promise.all([api.getPermissionsAsync(), api.getAllScheduledNotificationsAsync()]);
  assert.deepEqual(permission, { status: 'granted' });
  assert.equal(inventory, state.inventory);
  assert.equal(state.loads, 1);
  assert.deepEqual(state.calls, ['permissions', 'inventory']);
});

test('failed SDK import never fabricates results; explicit next operation may load again', async () => {
  const { state, api } = fixture();
  state.failLoad = true;
  const results = await Promise.allSettled([api.getPermissionsAsync(), api.getAllScheduledNotificationsAsync()]);
  assert.deepEqual(results.map(row => row.status), ['rejected', 'rejected']);
  assert.equal(state.loads, 1);
  assert.deepEqual(state.calls, []);
  state.failLoad = false;
  assert.equal(await api.getAllScheduledNotificationsAsync(), state.inventory);
  assert.equal(state.loads, 2);
});

test('typed trigger mapping preserves Android one-shot bestEffort and iOS UTC calendar inputs', async () => {
  const { state, api } = fixture();
  for (const trigger of [date, calendar]) {
    assert.equal(await api.getNextTriggerDateAsync(trigger), Date.parse(content.data[PAYMENT_REMINDER_DATA_KEY].triggerAt));
    assert.equal(await api.scheduleNotificationAsync({ content, trigger }), 'scheduled-native');
  }
  assert.deepEqual(state.triggers, [date, calendar]);
  assert.deepEqual(state.requests, [{ content, trigger: date }, { content, trigger: calendar }]);
  assert.equal(state.loads, 1);
});

test('permissions map explicit Android and iOS scopes without requesting push tokens or exact alarms', async () => {
  const { state, api } = fixture();
  const ios = { ios: { allowAlert: true, allowBadge: false, allowSound: false } } as const;
  await api.requestPermissionsAsync();
  await api.requestPermissionsAsync(ios);
  assert.deepEqual(state.permissions, [{ android: {} }, ios]);
  assert.deepEqual(state.calls, ['prompt', 'prompt']);
});

test('channel creation is restricted to the reminder channel and exact SDK default importance; cancel stays single-ID', async () => {
  const { state, api } = fixture();
  await assert.rejects(api.setNotificationChannelAsync('foreign', { name: 'Other', importance: 5 }));
  await assert.rejects(api.setNotificationChannelAsync(PAYMENT_REMINDER_CHANNEL, { name: 'Payment reminders', importance: 7 }));
  assert.equal(state.loads, 0);
  await api.getNotificationChannelAsync(PAYMENT_REMINDER_CHANNEL);
  await api.setNotificationChannelAsync(PAYMENT_REMINDER_CHANNEL, { name: 'Payment reminders', importance: 5 });
  await api.cancelScheduledNotificationAsync('scheduled-native');
  assert.deepEqual(state.channels, [{ name: 'Payment reminders', importance: 5 }]);
  assert.deepEqual(state.calls, ['channel:' + PAYMENT_REMINDER_CHANNEL, 'set:' + PAYMENT_REMINDER_CHANNEL, 'cancel:scheduled-native']);
});

test('actual native factory refuses non-development Node runtime without loading native modules', () => {
  assert.throws(() => createSyntheticNativePaymentReminderScheduler('android', async () => {
    throw new Error('must not read owner context');
  }, () => '2026-12-31T00:00:00.000Z', 30), /development only/);
});

test('locked SDK release and local module entry points are explicit; no runtime notification barrel import', () => {
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
  const requireFromRoot = createRequire(join(root, 'package.json'));
  const packagePath = requireFromRoot.resolve('expo-notifications/package.json');
  const installed = JSON.parse(readFileSync(packagePath, 'utf8'));
  assert.equal(installed.version, '58.1.11', 'Review the internal local module boundary before upgrading Expo Notifications');
  assert.equal(lock.packages['node_modules/expo-notifications'].version, installed.version);
  const source = readFileSync(join(root, 'src/platform/reminders/native-payment-reminder-scheduler.ts'), 'utf8');
  const imports = [...source.matchAll(/import\('([^']+)'\)/g)].map(match => match[1]);
  assert.deepEqual(imports, [
    'expo-notifications/build/NotificationPermissions',
    'expo-notifications/build/getNotificationChannelAsync',
    'expo-notifications/build/setNotificationChannelAsync',
    'expo-notifications/build/getAllScheduledNotificationsAsync',
    'expo-notifications/build/getNextTriggerDateAsync',
    'expo-notifications/build/scheduleNotificationAsync',
    'expo-notifications/build/cancelScheduledNotificationAsync',
    'expo-notifications/build/Notifications.types',
    'expo-notifications/build/NotificationChannelManager.types',
    'react-native',
    'expo',
  ]);
  for (const entry of imports.filter(name => name.startsWith('expo-notifications/'))) {
    assert.ok(requireFromRoot.resolve(entry).length > 0);
  }
  assert.doesNotMatch(source, /import\s+(?!type\b)[^;\n]+from\s+['"]expo-notifications['"]/);
});


test('local capability admission rejects missing and partial modules independently on both platforms', () => {
  const scheduler = Object.fromEntries(['getAllScheduledNotificationsAsync', 'getNextTriggerDateAsync', 'scheduleNotificationAsync', 'cancelScheduledNotificationAsync'].map(name => [name, () => {}]));
  const permissions = { getPermissionsAsync() {}, requestPermissionsAsync() {} };
  const channels = { getNotificationChannelAsync() {}, setNotificationChannelAsync() {} };
  const modules: Record<string, unknown> = { ExpoNotificationScheduler: scheduler, ExpoNotificationPermissionsModule: permissions, ExpoNotificationChannelManager: channels };
  for (const platform of ['android', 'ios'] as const) {
    assert.doesNotThrow(() => assertLocalNotificationCapabilities(platform, name => modules[name]));
    for (const missing of ['ExpoNotificationScheduler', 'ExpoNotificationPermissionsModule', ...(platform === 'android' ? ['ExpoNotificationChannelManager'] : [])]) {
      assert.throws(() => assertLocalNotificationCapabilities(platform, name => name === missing ? null : modules[name]), /unsupported/);
      assert.throws(() => assertLocalNotificationCapabilities(platform, name => name === missing ? {} : modules[name]), /unsupported/);
    }
  }
  assert.doesNotThrow(() => assertLocalNotificationCapabilities('ios', name => name === 'ExpoNotificationChannelManager' ? null : modules[name]));
});


test('non-development Expo Go scheduler construction requires a matching issued preview permit and remains inert', () => {
  for (const platform of ['android', 'ios'] as const) {
    const permit = resolveV10RuntimeAdmission({ platform, dev: false, executionEnvironment: 'storeClient', appOwnership: 'expo',
      expoVersion: '58.1.3', manifestRuntimeVersion: 'exposdk:58.0.0', owner: 'tnyx-23', slug: 'tanik',
      projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5', previewMarker: V10_EXPO_GO_PREVIEW_MARKER, scopeKey: '@tnyx-23/tanik' });
    assert.ok(permit);
    const never = async () => { throw new Error('must not observe on construction'); };
    assert.doesNotThrow(() => createSyntheticNativePaymentReminderScheduler(platform, never, () => { throw new Error('must not read clock'); }, 60, permit));
    assert.throws(() => createSyntheticNativePaymentReminderScheduler(platform === 'ios' ? 'android' : 'ios', never, () => '2026-12-12T00:00:00.000Z', 60, permit));
    assert.throws(() => createSyntheticNativePaymentReminderScheduler(platform, never, () => '2026-12-12T00:00:00.000Z', 60,
      { kind: 'expo-go-preview', platform, scopeKey: '@tnyx-23/tanik' }));
  }
});

function manualDeadline() {
  const rows: { expire: () => void; milliseconds: number; cancelled: boolean }[] = [];
  return { rows, schedule(expire: () => void, milliseconds: number) {
    const row = { expire, milliseconds, cancelled: false }; rows.push(row);
    return () => { row.cancelled = true; };
  } };
}
const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('a timed-out SDK load cannot initiate a late notification or admit another native operation', async () => {
  const { state, sdk } = fixture();
  let resolveLoad!: (value: LocalExpoNotificationSdk) => void;
  const loading = new Promise<LocalExpoNotificationSdk>(resolve => { resolveLoad = resolve; });
  const deadline = manualDeadline();
  const api = createLocalExpoReminderApi(() => loading, deadline.schedule);
  const pending = api.scheduleNotificationAsync({ content, trigger: date });
  const failed = assert.rejects(pending, /unavailable/);
  await flush();
  assert.equal(deadline.rows.length, 1, 'Native operations require a bounded deadline');
  assert.equal(deadline.rows[0].milliseconds, 15_000);
  deadline.rows[0].expire(); await failed;
  resolveLoad(sdk); await flush();
  assert.deepEqual(state.requests, []);
  await assert.rejects(api.getAllScheduledNotificationsAsync(), /unavailable/);
  assert.deepEqual(state.calls, []);
  assert.equal(deadline.rows[0].cancelled, true);
});

test('unknown native schedule outcome quarantines reminders even after a late acknowledgment', async () => {
  const { state, sdk } = fixture();
  let acknowledge!: (id: string) => void;
  const pendingNative = new Promise<string>(resolve => { acknowledge = resolve; });
  const deadline = manualDeadline();
  const api = createLocalExpoReminderApi(async () => ({ ...sdk, async scheduleNotificationAsync(input) {
    state.requests.push(input); return pendingNative;
  } }), deadline.schedule);
  const pending = api.scheduleNotificationAsync({ content, trigger: date });
  const failed = assert.rejects(pending, /unavailable/);
  await flush(); assert.equal(state.requests.length, 1);
  assert.equal(deadline.rows.length, 1, 'Native scheduling requires a bounded deadline');
  deadline.rows[0].expire(); await failed;
  acknowledge('late-native-id'); await flush();
  await assert.rejects(api.scheduleNotificationAsync({ content, trigger: date }), /unavailable/);
  await assert.rejects(api.getAllScheduledNotificationsAsync(), /unavailable/);
  assert.equal(state.requests.length, 1, 'Never replay an uncertain native effect');
});

test('an explicit permission prompt has its own bounded deadline without fabricating denial', async () => {
  const { sdk } = fixture();
  const deadline = manualDeadline();
  const api = createLocalExpoReminderApi(async () => ({ ...sdk, requestPermissionsAsync: () => new Promise(() => {}) }), deadline.schedule);
  const pending = api.requestPermissionsAsync();
  const failed = assert.rejects(pending, /unavailable/);
  await flush(); assert.equal(deadline.rows.length, 1);
  assert.equal(deadline.rows[0].milliseconds, 60_000);
  deadline.rows[0].expire(); await failed;
  await assert.rejects(api.getPermissionsAsync(), /unavailable/);
});


test('a cancelled deadline cannot quarantine a completed native read', async () => {
  const { sdk } = fixture(); const deadline = manualDeadline();
  const api = createLocalExpoReminderApi(async () => sdk, deadline.schedule);
  assert.deepEqual(await api.getPermissionsAsync(), { status: 'granted' });
  assert.equal(deadline.rows[0].cancelled, true);
  deadline.rows[0].expire();
  assert.deepEqual(await api.getPermissionsAsync(), { status: 'granted' });
});
