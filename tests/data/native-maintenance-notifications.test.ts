import assert from 'node:assert/strict';
import test from 'node:test';
import { createNativeMaintenanceNotificationCleanup } from '../../src/platform/reminders/native-maintenance-notifications';
import { PAYMENT_REMINDER_CHANNEL, PAYMENT_REMINDER_DATA_KEY, type ExpoReminderApi } from '../../src/platform/reminders/expo-payment-reminder-port';

const request = { owner: 'payment-reminder-v1', accountId: 'card-a',
  occurrenceKey: JSON.stringify(['payment-reminder-v1', 'card-a', '2027-01-01', 1, 540]),
  triggerAt: '2027-01-01T00:00:00.000Z' };
const owned = { identifier: 'native-owned', content: { data: { [PAYMENT_REMINDER_DATA_KEY]: request } },
  trigger: { type: 'date', repeats: false, channelId: PAYMENT_REMINDER_CHANNEL,
    delivery: 'bestEffort', value: Date.parse(request.triggerAt) } };
const foreign = { identifier: 'native-foreign', content: { data: { feature: 'other' } }, trigger: null };

test('native cleanup verifies tagged owner and preserves unrelated notification', async () => {
  let rows: unknown[] = [owned, foreign];
  const cancelled: string[] = [];
  const api = {
    async getAllScheduledNotificationsAsync() { return rows; },
    async cancelScheduledNotificationAsync(id: string) {
      cancelled.push(id);
      rows = rows.filter(row => (row as { identifier: string }).identifier !== id);
    },
  } as ExpoReminderApi;
  const cleanup = createNativeMaintenanceNotificationCleanup('synthetic-db', 'android', async () => ['card-a'], api);
  assert.equal(await cleanup.cleanup(), 'verified-clean');
  assert.deepEqual(cancelled, ['native-owned']);
  assert.deepEqual(rows, [foreign]);
  assert.equal(await cleanup.verifyClean(), 'verified');
});

test('native cleanup accepts verified empty owned inventory and blocks unknown account ownership', async () => {
  let rows: unknown[] = [foreign], cancellations = 0;
  const api = { async getAllScheduledNotificationsAsync() { return rows; },
    async cancelScheduledNotificationAsync() { cancellations++; } } as unknown as ExpoReminderApi;
  const empty = createNativeMaintenanceNotificationCleanup('synthetic-db', 'android', async () => [], api);
  assert.equal(await empty.cleanup(), 'verified-clean');
  rows = [owned, foreign];
  const conflict = createNativeMaintenanceNotificationCleanup('synthetic-db', 'android', async () => [], api);
  assert.equal(await conflict.cleanup(), 'uncertain');
  assert.equal(cancellations, 0);
});
