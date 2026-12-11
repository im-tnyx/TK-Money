import { requireAccountFields, validateAccountId } from '../accounts/account-validation';
import { validateReminderRules, type PaymentReminderRule } from './payment-reminder';

export type ReminderPreferences = Readonly<{
  accountId: string; dueDay: number; revision: number;
  /** null = never configured; [] = explicitly disabled. */
  rules: readonly PaymentReminderRule[] | null;
}>;
export type ReminderSaveCommand = Readonly<{
  payloadVersion: 1; accountId: string; operationKey: string;
  expectedRevision: number; expectedDueDay: number; rules: readonly PaymentReminderRule[];
}>;
export type ReminderSaveResult = Readonly<{ status: 'saved' | 'replayed'; preferences: ReminderPreferences }>;

export function validateReminderRevision(value: unknown, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error('Invalid reminder revision');
  return value === 0 ? 0 : value;
}
export function validateReminderDueDay(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 31) throw new Error('Invalid reminder due day');
  return value;
}

/** Capture canonical detached input before crossing any async admission queue. */
export function validateReminderSaveCommand(input: unknown): ReminderSaveCommand {
  const raw = requireAccountFields(input, ['payloadVersion', 'accountId', 'operationKey', 'expectedRevision', 'expectedDueDay', 'rules']);
  if (raw.payloadVersion !== 1) throw new Error('Unsupported reminder command');
  return Object.freeze({
    payloadVersion: 1, accountId: validateAccountId(raw.accountId),
    operationKey: validateAccountId(raw.operationKey),
    expectedRevision: validateReminderRevision(raw.expectedRevision, 0, Number.MAX_SAFE_INTEGER - 1),
    expectedDueDay: validateReminderDueDay(raw.expectedDueDay), rules: validateReminderRules(raw.rules),
  });
}
export function validateReminderPreferences(input: unknown): ReminderPreferences {
  const raw = requireAccountFields(input, ['accountId', 'dueDay', 'revision', 'rules']);
  const revision = validateReminderRevision(raw.revision, 0, Number.MAX_SAFE_INTEGER);
  if ((revision === 0) !== (raw.rules === null)) throw new Error('Inconsistent reminder preference revision');
  return Object.freeze({ accountId: validateAccountId(raw.accountId), dueDay: validateReminderDueDay(raw.dueDay), revision,
    rules: raw.rules === null ? null : validateReminderRules(raw.rules) });
}
export function verifyReminderSaveResult(input: unknown, command: ReminderSaveCommand): ReminderSaveResult {
  const raw = requireAccountFields(input, ['status', 'preferences']);
  if (raw.status !== 'saved' && raw.status !== 'replayed') throw new Error('Invalid reminder save result');
  const preferences = validateReminderPreferences(raw.preferences);
  if (preferences.accountId !== command.accountId || preferences.dueDay !== command.expectedDueDay ||
    preferences.revision !== command.expectedRevision + 1 || JSON.stringify(preferences.rules) !== JSON.stringify(command.rules)) {
    throw new Error('Inconsistent reminder save result');
  }
  return Object.freeze({ status: raw.status, preferences });
}
