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
export type ScheduleReminderDeadline = (expire: () => void, milliseconds: number) => () => void;
const scheduleDeadline: ScheduleReminderDeadline = (expire, milliseconds) => {
  const timer = setTimeout(expire, milliseconds);
  return () => clearTimeout(timer);
};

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

/** Same verified local SDK boundary for maintenance inventory. No import or
 * native effect until the caller explicitly requests an observation. */
export function openLocalExpoReminderApi(): ExpoReminderApi {
  return createLocalExpoReminderApi(loadLocalExpoNotificationSdk);
}

/** Selected maintenance uses the same native capability gate as scheduling. */
export function openVerifiedLocalExpoReminderApi(platform: 'android' | 'ios', admission?: V10RuntimeAdmission): ExpoReminderApi {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  if ((!dev && (!isIssuedV10RuntimeAdmission(admission) || admission.kind !== 'expo-go-preview')) ||
      (admission && (!isIssuedV10RuntimeAdmission(admission) || admission.platform !== platform))) {
    throw new Error('Synthetic notifications are development only');
  }
  return createLocalExpoReminderApi(async () => {
    const { Platform } = await import('react-native');
    if (Platform.OS !== platform) throw new Error('Unexpected notification platform');
    const { requireOptionalNativeModule } = await import('expo');
    assertLocalNotificationCapabilities(platform, requireOptionalNativeModule);
    return loadLocalExpoNotificationSdk();
  });
}

/** Lazily bind one module set, including during concurrent observations.
 * An import rejection is not a successful permission or empty inventory.
 * Only a subsequent explicit operation may retry loading the module set. */
export function createLocalExpoReminderApi(load: LoadLocalExpoNotificationSdk, deadline: ScheduleReminderDeadline = scheduleDeadline): ExpoReminderApi {
  let loaded: Promise<LocalExpoNotificationSdk> | undefined;
  let quarantined = false;
  function sdk(): Promise<LocalExpoNotificationSdk> {
    if (!loaded) {
      loaded = Promise.resolve().then(load).catch(error => {
        loaded = undefined;
        throw error;
      });
    }
    return loaded;
  }
  // A missing response is neither denial nor an empty inventory. Bound each
  // native crossing so it cannot retain the Account mutation gate forever.
  // An in-flight effect may still commit after timeout: quarantine this API
  // for its lifetime, never retry it or chain a late load into a new effect.
  // Full restart creates a new API and reconciles actual OS inventory.
  function perform<T>(work: (native: LocalExpoNotificationSdk) => Promise<T>, milliseconds = 15_000): Promise<T> {
    if (quarantined) return Promise.reject(new Error('Local reminders unavailable'));
    return new Promise<T>((resolve, reject) => {
      let finished = false, cancel = () => {};
      const finish = (complete: () => void) => {
        if (finished) return;
        finished = true; cancel(); complete();
      };
      cancel = deadline(() => {
        if (finished) return;
        quarantined = true;
        finish(() => reject(new Error('Local reminders unavailable')));
      }, milliseconds);
      if (finished) { cancel(); return; }
      void Promise.resolve().then(async () => {
        if (quarantined) throw new Error('Local reminders unavailable');
        const native = await sdk();
        if (quarantined) throw new Error('Local reminders unavailable');
        return work(native);
      }).then(value => finish(() => quarantined ? reject(new Error('Local reminders unavailable')) : resolve(value)),
        error => finish(() => reject(error)));
    });
  }
  return Object.freeze({
    getPermissionsAsync: () => perform(native => native.getPermissionsAsync()),
    requestPermissionsAsync: options => perform(native => native.requestPermissionsAsync(options ?? { android: {} }), 60_000),
    getNotificationChannelAsync: id => perform(native => native.getNotificationChannelAsync(id)),
    setNotificationChannelAsync: async (id, channel) => {
      if (id !== PAYMENT_REMINDER_CHANNEL || channel.importance !== 5) throw new Error('Unsupported reminder channel configuration');
      return perform(native => native.setNotificationChannelAsync(id, { name: channel.name, importance: native.defaultImportance }));
    },
    getAllScheduledNotificationsAsync: () => perform(native => native.getAllScheduledNotificationsAsync()),
    getNextTriggerDateAsync: trigger => perform(native => native.getNextTriggerDateAsync(sdkTrigger(native, trigger))),
    scheduleNotificationAsync: input => perform(native => native.scheduleNotificationAsync({ content: input.content, trigger: sdkTrigger(native, input.trigger) })),
    cancelScheduledNotificationAsync: id => perform(native => native.cancelScheduledNotificationAsync(id)),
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
  const api = openVerifiedLocalExpoReminderApi(platform, admission);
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
