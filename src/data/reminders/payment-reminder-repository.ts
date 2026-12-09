import { validateAccount, type Account } from '../../domain/accounts/account';
import { requireAccountFields, validateAccountId } from '../../domain/accounts/account-validation';
import { validateReminderRules, type PaymentReminderRule } from '../../domain/reminders/payment-reminder';
import type { createSqliteDatabase, ReadSession } from '../sqlite/database';
import { PAYMENT_REMINDER_SCHEMA_SQL } from '../sqlite/payment-reminder-schema';

export type VerifiedReminderTarget = Readonly<{ account: Account; dueDay: number }>;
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

/** The integrating versioned owner must verify the full actual schema, account
 * evidence, current due-day preference and idle recovery lanes in this same
 * session. This repository neither opens a connection nor activates a schema.
 * The callback must not re-enter the manager or use a different connection. */
export type VerifyReminderTarget = (session: ReadSession, accountId: string) => Promise<VerifiedReminderTarget | null>;
type Database = Pick<ReturnType<typeof createSqliteDatabase>, 'write'>;
type StoredRow = { account_id: string; revision: number; command_json: string };
type Captured = Readonly<{ command: ReminderSaveCommand; json: string }>;

function revision(value: unknown, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum || value > maximum) throw new Error('Invalid reminder revision');
  return value === 0 ? 0 : value;
}
function dueDay(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 31) throw new Error('Invalid reminder due day');
  return value;
}
function capture(input: unknown): Captured {
  const raw = requireAccountFields(input, ['payloadVersion', 'accountId', 'operationKey', 'expectedRevision', 'expectedDueDay', 'rules']);
  if (raw.payloadVersion !== 1) throw new Error('Unsupported reminder command');
  const command: ReminderSaveCommand = Object.freeze({
    payloadVersion: 1, accountId: validateAccountId(raw.accountId),
    operationKey: validateAccountId(raw.operationKey),
    expectedRevision: revision(raw.expectedRevision, 0, Number.MAX_SAFE_INTEGER - 1),
    expectedDueDay: dueDay(raw.expectedDueDay), rules: validateReminderRules(raw.rules),
  });
  return Object.freeze({ command, json: JSON.stringify(command) });
}

async function requireSchema(session: ReadSession): Promise<void> {
  const objects = await session.all<{ name: string; type: string; sql: string }>(
    "SELECT name,type,sql FROM sqlite_schema WHERE (name=? OR tbl_name=?) AND substr(name,1,7)<>'sqlite_'",
    ['payment_reminder_preferences', 'payment_reminder_preferences']);
  if (objects.length !== 1 || objects[0].name !== 'payment_reminder_preferences' || objects[0].type !== 'table' ||
      objects[0].sql !== PAYMENT_REMINDER_SCHEMA_SQL.slice(0, -1) ||
      (await session.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys !== 1 ||
      await session.first('PRAGMA foreign_key_check', [])) throw new Error('Reminder storage unavailable');
}

async function requireTarget(session: ReadSession, id: string, verify: VerifyReminderTarget): Promise<number> {
  await requireSchema(session);
  // The caller supplies independently verified current terms; also require
  // the same canonical account to exist in this transaction's actual database.
  const target = await verify(session, id);
  if (!target) throw new Error('Reminder target unavailable');
  const account = validateAccount(target.account);
  if (account.id !== id || account.status !== 'active' || account.type !== 'credit-card') throw new Error('Unsupported reminder target');
  const stored = validateAccount(await session.first('SELECT id,name,type,currency,status FROM accounts WHERE id=?', [id]));
  if (JSON.stringify(stored) !== JSON.stringify(account)) throw new Error('Reminder target changed');
  return dueDay(target.dueDay);
}

async function readStored(session: ReadSession, id: string): Promise<Readonly<{ revision: number; captured: Captured }> | null> {
  const row = await session.first<StoredRow>('SELECT account_id,revision,command_json FROM payment_reminder_preferences WHERE account_id=?', [id]);
  if (!row) return null;
  const savedRevision = revision(row.revision, 1, Number.MAX_SAFE_INTEGER);
  if (row.account_id !== id || typeof row.command_json !== 'string') throw new Error('Reminder evidence inconsistent');
  const captured = capture(JSON.parse(row.command_json));
  if (captured.json !== row.command_json || captured.command.accountId !== id ||
      captured.command.expectedRevision + 1 !== savedRevision) throw new Error('Reminder evidence inconsistent');
  return Object.freeze({ revision: savedRevision, captured });
}

function preferences(id: string, day: number, stored: Awaited<ReturnType<typeof readStored>>): ReminderPreferences {
  return Object.freeze({ accountId: id, dueDay: day, revision: stored?.revision ?? 0, rules: stored?.captured.command.rules ?? null });
}

/** One atomic preference row and compare-and-set revision. A committed latest
 * exact command is retryable after response loss. Older superseded commands
 * are stale, not replayable; operation keys are account-local, not ledger keys.
 * Never schedule a notification, mutate an account or post money here. */
export function createPaymentReminderRepository(database: Database, verifyTarget: VerifyReminderTarget) {
  return Object.freeze({
    read(accountId: unknown): Promise<ReminderPreferences> {
      const id = validateAccountId(accountId);
      return database.write(async session => preferences(id, await requireTarget(session, id, verifyTarget), await readStored(session, id)));
    },
    save(input: unknown): Promise<ReminderSaveResult> {
      const captured = capture(input); // Detach before entering the manager queue.
      const command = captured.command;
      return database.write(async session => {
        const id = command.accountId;
        const day = await requireTarget(session, id, verifyTarget);
        if (day !== command.expectedDueDay) throw new Error('Reminder due day changed');
        const before = await readStored(session, id);
        if (before?.captured.command.operationKey === command.operationKey) {
          if (before.captured.json !== captured.json) throw new Error('Reminder command conflict');
          return Object.freeze({ status: 'replayed' as const, preferences: preferences(id, day, before) });
        }
        if ((before?.revision ?? 0) !== command.expectedRevision) throw new Error('Stale reminder revision');
        const nextRevision = command.expectedRevision + 1;
        const result = before === null
          ? await session.run('INSERT INTO payment_reminder_preferences(account_id,revision,command_json) VALUES (?,?,?)',
              [id, nextRevision, captured.json])
          : await session.run('UPDATE payment_reminder_preferences SET revision=?,command_json=? WHERE account_id=? AND revision=? AND command_json=?',
              [nextRevision, captured.json, id, before.revision, before.captured.json]);
        if (result.changes !== 1) throw new Error('Reminder write conflict');
        const after = await readStored(session, id);
        if (!after || after.revision !== nextRevision || after.captured.json !== captured.json ||
            await requireTarget(session, id, verifyTarget) !== day) throw new Error('Reminder write verification failed');
        return Object.freeze({ status: 'saved' as const, preferences: preferences(id, day, after) });
      });
    },
  });
}
