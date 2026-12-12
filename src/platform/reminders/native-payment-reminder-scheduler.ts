import { isIssuedV10RuntimeAdmission, type V10RuntimeAdmission } from '../accounts/v10-runtime-admission';
import type { AndroidImportance, NotificationChannelInput, NotificationPermissionsRequest,
  NotificationRequestInput, SchedulableNotificationTriggerInput, SchedulableTriggerInputTypes } from 'expo-notifications';
import { createExpoPaymentReminderPort, PAYMENT_REMINDER_CHANNEL,
  type ExpoReminderApi, type ExpoReminderTrigger, type ReadReminderContext } from './expo-payment-reminder-port';
import { createPaymentReminderScheduler } from './payment-reminder-scheduler';

/** Only local operations. SDK input declarations are compile-time checked;
 * outputs remain unknown until the verified port decodes them. */
export type LocalExpoNotificationSdk = Readonly<{
  dateType: SchedulableTriggerInputTypes.DATE;
  calendarType: SchedulableTriggerInputTypes.CALENDAR;
  defaultImportance: AndroidImportance.DEFAULT;
  getPermissionsAsync(): Promise<unknown>;
  requestPermissionsAsync(options?: NotificationPermissionsRequest): Promise<unknown>;
  getNotificationChannelAsync(id: string): Promise<unknown>;
  setNotificationChannelAsync(id: string, channel: NotificationChannelInput): Promise<unknown>;
  getAllScheduledNotificationsAsync(): Promise<unknown>;
  getNextTriggerDateAsync(trigger: SchedulableNotificationTriggerInput): Promise<unknown>;
  scheduleNotificationAsync(input: NotificationRequestInput): Promise<unknown>;
  cancelScheduledNotificationAsync(id: string): Promise<void>;
}>;
export type LoadLocalExpoNotificationSdk = () => Promise<LocalExpoNotificationSdk>;

function sdkTrigger(sdk: LocalExpoNotificationSdk, trigger: ExpoReminderTrigger): SchedulableNotificationTriggerInput {
  return trigger.type === 'date'
    ? { ...trigger, type: sdk.dateType }
    : { ...trigger, type: sdk.calendarType };
}

/** Intentionally import the locked SDK's individual local modules, not its
 * runtime barrel: the SDK 58 barrel loads DevicePushTokenAutoRegistration.fx.
 * Internal module paths are version-sensitive; the locked release/path
 * contract test must be reviewed before a dependency upgrade. No import on
 * construction and no push registration, token reads or server calls here. */
const loadLocalExpoNotificationSdk: LoadLocalExpoNotificationSdk = async () => {
  const [permissions, getChannel, setChannel, inventory, next, schedule, cancel, triggers, channels] = await Promise.all([
    import('expo-notifications/build/NotificationPermissions'),
    import('expo-notifications/build/getNotificationChannelAsync'),
    import('expo-notifications/build/setNotificationChannelAsync'),
    import('expo-notifications/build/getAllScheduledNotificationsAsync'),
    import('expo-notifications/build/getNextTriggerDateAsync'),
    import('expo-notifications/build/scheduleNotificationAsync'),
    import('expo-notifications/build/cancelScheduledNotificationAsync'),
    import('expo-notifications/build/Notifications.types'),
    import('expo-notifications/build/NotificationChannelManager.types'),
  ]);
  return {
    dateType: triggers.SchedulableTriggerInputTypes.DATE,
    calendarType: triggers.SchedulableTriggerInputTypes.CALENDAR,
    defaultImportance: channels.AndroidImportance.DEFAULT,
    getPermissionsAsync: permissions.getPermissionsAsync,
    requestPermissionsAsync: permissions.requestPermissionsAsync,
    getNotificationChannelAsync: getChannel.getNotificationChannelAsync,
    setNotificationChannelAsync: setChannel.setNotificationChannelAsync,
    getAllScheduledNotificationsAsync: inventory.getAllScheduledNotificationsAsync,
    getNextTriggerDateAsync: next.getNextTriggerDateAsync,
    scheduleNotificationAsync: schedule.scheduleNotificationAsync,
    cancelScheduledNotificationAsync: cancel.cancelScheduledNotificationAsync,
  };
};

/** Lazily bind one module set, including during concurrent observations.
 * An import rejection is not a successful permission or empty inventory.
 * Only a subsequent explicit operation may retry loading the module set. */
export function createLocalExpoReminderApi(load: LoadLocalExpoNotificationSdk): ExpoReminderApi {
  let loaded: Promise<LocalExpoNotificationSdk> | undefined;
  function sdk(): Promise<LocalExpoNotificationSdk> {
    if (!loaded) {
      loaded = Promise.resolve().then(load).catch(error => {
        loaded = undefined;
        throw error;
      });
    }
    return loaded;
  }
  return Object.freeze({
    getPermissionsAsync: async () => (await sdk()).getPermissionsAsync(),
    requestPermissionsAsync: async options => (await sdk()).requestPermissionsAsync(options ?? { android: {} }),
    getNotificationChannelAsync: async id => (await sdk()).getNotificationChannelAsync(id),
    setNotificationChannelAsync: async (id, channel) => {
      if (id !== PAYMENT_REMINDER_CHANNEL || channel.importance !== 5) throw new Error('Unsupported reminder channel configuration');
      const native = await sdk();
      return native.setNotificationChannelAsync(id, { name: channel.name, importance: native.defaultImportance });
    },
    getAllScheduledNotificationsAsync: async () => (await sdk()).getAllScheduledNotificationsAsync(),
    getNextTriggerDateAsync: async trigger => {
      const native = await sdk();
      return native.getNextTriggerDateAsync(sdkTrigger(native, trigger));
    },
    scheduleNotificationAsync: async input => {
      const native = await sdk();
      return native.scheduleNotificationAsync({ content: input.content, trigger: sdkTrigger(native, input.trigger) });
    },
    cancelScheduledNotificationAsync: async id => (await sdk()).cancelScheduledNotificationAsync(id),
  });
}

/** Guarded synthetic live composition. The exclusive Account owner owns
 * one scheduler and supplies verified context/clock. Native method presence
 * is checked independently before importing any local SDK entry point. Construction cannot prompt, load native modules or schedule.
 * Runtime platform is verified before the first real local SDK import. */
export function createSyntheticNativePaymentReminderScheduler(platform: 'android' | 'ios',
  readContext: ReadReminderContext, readNow: () => string, devicePendingBudget: number, admission?: V10RuntimeAdmission) {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  if ((!dev && (!isIssuedV10RuntimeAdmission(admission) || admission.kind !== 'expo-go-preview')) ||
      (admission && (!isIssuedV10RuntimeAdmission(admission) || admission.platform !== platform))) {
    throw new Error('Synthetic notifications are development only');
  }
  const api = createLocalExpoReminderApi(async () => {
    const { Platform } = await import('react-native');
    if (Platform.OS !== platform) throw new Error('Unexpected notification platform');
    const { requireOptionalNativeModule } = await import('expo');
    assertLocalNotificationCapabilities(platform, requireOptionalNativeModule);
    return loadLocalExpoNotificationSdk();
  });
  return createPaymentReminderScheduler(createExpoPaymentReminderPort(api, platform, readContext, readNow), devicePendingBudget);
}

/** SDK method presence is required independently of Account admission. Expo Go
 * and older installed binaries can omit modules. Do not load the notification
 * barrel or substitute empty inventory/denial for unsupported capabilities. */
export function assertLocalNotificationCapabilities(platform: 'android' | 'ios', read: (name: string) => unknown): void {
  const required: Record<string, readonly string[]> = {
    ExpoNotificationScheduler: ['getAllScheduledNotificationsAsync', 'getNextTriggerDateAsync', 'scheduleNotificationAsync', 'cancelScheduledNotificationAsync'],
    ExpoNotificationPermissionsModule: ['getPermissionsAsync', 'requestPermissionsAsync'],
    ...(platform === 'android' ? { ExpoNotificationChannelManager: ['getNotificationChannelAsync', 'setNotificationChannelAsync'] } : {}),
  };
  for (const [name, methods] of Object.entries(required)) {
    const native = read(name) as Record<string, unknown> | null;
    if (!native || methods.some(method => typeof native[method] !== 'function')) throw new Error('Local reminders unsupported');
  }
}
