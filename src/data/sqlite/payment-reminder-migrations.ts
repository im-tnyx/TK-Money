import { INVESTMENT_MIGRATIONS } from './investment-migrations';
import { PAYMENT_REMINDER_SCHEMA_SQL } from './payment-reminder-schema';
import type { Migration } from './schema';

/** Additive V11 only. Historical financial migrations remain byte-for-byte. */
export const PAYMENT_REMINDER_MIGRATIONS: readonly Migration[] = Object.freeze([
  ...INVESTMENT_MIGRATIONS,
  Object.freeze({ version: 11, sql: PAYMENT_REMINDER_SCHEMA_SQL }),
]);
