import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { validateAccount } from '../../src/domain/accounts/account';
import { DEFAULT_REMINDER_RULES } from '../../src/domain/reminders/payment-reminder';
import { createPaymentReminderService } from '../../src/features/accounts/application/payment-reminder-service';
import { createPaymentReminderScheduler } from '../../src/platform/reminders/payment-reminder-scheduler';
import type { PendingNotification } from '../../src/domain/reminders/notification-reconciliation';
import { createPaymentReminderRepository, type VerifyReminderTarget } from '../../src/data/reminders/payment-reminder-repository';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { INITIAL_MIGRATIONS } from '../../src/data/sqlite/schema';
import { PAYMENT_REMINDER_SCHEMA_SQL } from '../../src/data/sqlite/payment-reminder-schema';

// Isolated synthetic fixture, NOT a finance migration or native schema version.
const migrations = [...INITIAL_MIGRATIONS, { version: 2, sql:
  'CREATE TABLE fixture_card_terms (account_id TEXT PRIMARY KEY REFERENCES accounts(id), due_day INTEGER NOT NULL CHECK(due_day BETWEEN 1 AND 31)) STRICT;\n' +
  PAYMENT_REMINDER_SCHEMA_SQL }];
type Faults = { afterRun?: (sql: string) => void; afterExec?: (sql: string) => void };
function driver(path: string, faults: Faults): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { const changes = Number(db.prepare(sql).run(...params).changes); faults.afterRun?.(sql); return { changes }; },
    close: async () => { db.close(); } };
}
const database = (path: string, faults: Faults = {}) => createSqliteDatabase(async () => driver(path, faults), migrations);
type Database = ReturnType<typeof database>;

// Test-only authoritative resolver. Production must supply its complete verified
// account evidence and recovery checks, not this synthetic terms table.
const verify: VerifyReminderTarget = async (session, id) => {
  const raw = await session.first('SELECT id,name,type,currency,status FROM accounts WHERE id=?', [id]);
  const terms = await session.first<{ due_day: number }>('SELECT due_day FROM fixture_card_terms WHERE account_id=?', [id]);
  return raw && terms ? { account: validateAccount(raw), dueDay: terms.due_day } : null;
};
const command = (accountId = 'card-a', expectedRevision = 0, operationKey = 'save-1') => ({
  payloadVersion: 1, accountId, operationKey, expectedRevision, expectedDueDay: 8, rules: DEFAULT_REMINDER_RULES,
});
const repo = (db: Database, target = verify) => createPaymentReminderRepository(db, target);
const count = (db: Database) => db.read(async session => (await session.first<{ n: number }>('SELECT COUNT(*) AS n FROM payment_reminder_preferences', []))!.n);
async function fixture(work: (path: string, db: Database, faults: Faults) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-reminder-'));
  const path = join(dir, 'fixture.db'), faults: Faults = {}, db = database(path, faults);
  try {
    await db.write(async session => {
      for (const [id, type, status] of [['card-a','credit-card','active'], ['card-b','credit-card','active'], ['cash','cash','active'], ['archived','credit-card','archived']]) {
        await session.run('INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)', [id, id, type, 'INR', status]);
        await session.run('INSERT INTO fixture_card_terms VALUES (?,?)', [id, 8]);
      }
    });
    await work(path, db, faults);
  } finally { try { await db.close(); } finally { rmSync(dir, { recursive: true, force: true }); } }
}

test('missing preferences remain unconfigured; explicit empty rules survive reopen as disabled', async () => fixture(async (path, db) => {
  const current = repo(db);
  assert.deepEqual(await current.read('card-a'), { accountId: 'card-a', dueDay: 8, revision: 0, rules: null });
  assert.equal(await count(db), 0);
  assert.deepEqual(await current.save({ ...command(), rules: [] }), {
    status: 'saved', preferences: { accountId: 'card-a', dueDay: 8, revision: 1, rules: [] },
  });
  await db.close();
  const reopened = database(path);
  try {
    assert.deepEqual(await repo(reopened).read('card-a'), { accountId: 'card-a', dueDay: 8, revision: 1, rules: [] });
    assert.equal((await repo(reopened).read('card-b')).rules, null);
  } finally { await reopened.close(); }
}));

test('account-scoped rules are canonical, independent and detached', async () => fixture(async (_path, db) => {
  const current = repo(db);
  const raw = [{ days: 0, minutes: 540 }, { days: 7, minutes: 540 }];
  const pending = current.save({ ...command(), rules: raw });
  raw[0].minutes = 720; raw.push({ days: 3, minutes: 480 });
  const a = await pending;
  await current.save({ ...command('card-b'), rules: [{ days: 3, minutes: 600 }] });
  assert.deepEqual(a.preferences.rules, DEFAULT_REMINDER_RULES);
  assert.ok(Object.isFrozen(a.preferences) && Object.isFrozen(a.preferences.rules));
  assert.deepEqual((await current.read('card-a')).rules, DEFAULT_REMINDER_RULES);
  assert.deepEqual((await current.read('card-b')).rules, [{ days: 3, minutes: 600 }]);
  assert.equal(await count(db), 2);
}));

test('exact latest retries replay; changed command keys and superseded revisions conflict', async () => fixture(async (_path, db) => {
  const current = repo(db), first = command();
  assert.equal((await current.save(first)).status, 'saved');
  assert.equal((await current.save({ ...first, rules: [...first.rules].reverse() })).status, 'replayed');
  await assert.rejects(current.save({ ...first, rules: [] }));
  await assert.rejects(current.save(command('card-a', 0, 'stale')));
  const second = { ...command('card-a', 1, 'save-2'), rules: [] };
  assert.equal((await current.save(second)).preferences.revision, 2);
  await assert.rejects(current.save(first));
  assert.equal((await current.save(second)).status, 'replayed');
  assert.deepEqual((await current.read('card-a')).rules, []);
}));

test('simultaneous saves from one revision cannot both win', async () => fixture(async (_path, db) => {
  const current = repo(db);
  const results = await Promise.allSettled([
    current.save(command()), current.save({ ...command('card-a', 0, 'other'), rules: [] }),
  ]);
  assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected']);
  assert.equal((await current.read('card-a')).revision, 1);
  assert.deepEqual((await current.read('card-a')).rules, DEFAULT_REMINDER_RULES);
}));

test('missing, archived, non-card and mismatched verified targets never write', async () => fixture(async (_path, db) => {
  for (const id of ['missing', 'archived', 'cash']) {
    await assert.rejects(repo(db).read(id));
    await assert.rejects(repo(db).save(command(id)));
  }
  const wrongAccount: VerifyReminderTarget = (session) => verify(session, 'card-b');
  await assert.rejects(repo(db, wrongAccount).save(command()));
  const wrongRecord: VerifyReminderTarget = async (session, id) => {
    const target = (await verify(session, id))!;
    return { ...target, account: { ...target.account, name: 'Wrong' } };
  };
  await assert.rejects(repo(db, wrongRecord).read('card-a'));
  assert.equal(await count(db), 0);
}));

test('changed due-day preference rejects stale save or retry but preserves relative rules', async () => fixture(async (_path, db) => {
  const current = repo(db);
  await current.save(command());
  await db.write(session => session.run('UPDATE fixture_card_terms SET due_day=31 WHERE account_id=?', ['card-a']));
  await assert.rejects(current.save(command()));
  await assert.rejects(current.save(command('card-a', 1, 'save-2')));
  assert.deepEqual(await current.read('card-a'), { accountId: 'card-a', dueDay: 31, revision: 1, rules: DEFAULT_REMINDER_RULES });
  const result = await current.save({ ...command('card-a', 1, 'save-2'), expectedDueDay: 31 });
  assert.equal(result.preferences.revision, 2);
}));

test('malformed commands are rejected before queue entry', async () => fixture(async (_path, db) => {
  const current = repo(db);
  for (const patch of [{ accountId: '' }, { operationKey: ' invalid' }, { payloadVersion: 2 },
    { expectedRevision: -1 }, { expectedRevision: Number.MAX_SAFE_INTEGER }, { expectedRevision: 0.5 },
    { expectedDueDay: 0 }, { expectedDueDay: '8' }, { rules: null },
    { rules: [{ days: 7, minutes: 540 }, { days: 7, minutes: 540 }] }, { extra: true }]) {
    assert.throws(() => current.save({ ...command(), ...patch }));
  }
  assert.equal(await count(db), 0);
}));

test('failure after materializing insert rolls back and exact retry can save', async () => fixture(async (_path, db, faults) => {
  faults.afterRun = sql => { if (sql.startsWith('INSERT INTO payment_reminder_preferences')) throw new Error('fixture fault'); };
  await assert.rejects(repo(db).save(command()));
  faults.afterRun = undefined;
  assert.equal(await count(db), 0);
  assert.equal((await repo(db).save(command())).status, 'saved');
}));

test('failure after materializing update preserves previous revision and rules', async () => fixture(async (_path, db, faults) => {
  const current = repo(db);
  await current.save(command());
  faults.afterRun = sql => { if (sql.startsWith('UPDATE payment_reminder_preferences')) throw new Error('fixture fault'); };
  const next = { ...command('card-a', 1, 'save-2'), rules: [] };
  await assert.rejects(current.save(next));
  faults.afterRun = undefined;
  assert.equal((await current.read('card-a')).revision, 1);
  assert.deepEqual((await current.read('card-a')).rules, DEFAULT_REMINDER_RULES);
  assert.equal((await current.save(next)).preferences.revision, 2);
}));

test('lost commit response retires manager; reopened exact latest command recovers without a second write', async () => fixture(async (path, db, faults) => {
  faults.afterExec = sql => { if (sql === 'COMMIT') throw new Error('fixture lost response'); };
  await assert.rejects(repo(db).save(command()), error => error instanceof SqliteFoundationError && error.code === 'rollback');
  faults.afterExec = undefined;
  await assert.rejects(repo(db).read('card-a'), error => error instanceof SqliteFoundationError && error.code === 'unusable');
  const reopened = database(path);
  try {
    const current = repo(reopened);
    assert.equal((await current.read('card-a')).revision, 1);
    assert.equal((await current.save(command())).status, 'replayed');
    assert.equal((await current.read('card-a')).revision, 1);
  } finally { await reopened.close(); }
}));

test('noncanonical or inconsistent retained evidence fails closed instead of being overwritten', async () => fixture(async (_path, db) => {
  const current = repo(db);
  await current.save(command());
  await db.write(session => session.run('UPDATE payment_reminder_preferences SET command_json=command_json||? WHERE account_id=?', [' ', 'card-a']));
  await assert.rejects(current.read('card-a'));
  await assert.rejects(current.save(command('card-a', 1, 'save-2')));
  await db.write(session => session.run('UPDATE payment_reminder_preferences SET command_json=?,revision=? WHERE account_id=?', [JSON.stringify(command()), 2, 'card-a']));
  await assert.rejects(current.read('card-a'));
  assert.equal(await count(db), 1);
}));

test('extra trigger or wrong reminder schema refuses reads and writes', async () => fixture(async (path, db) => {
  await db.close();
  const raw = new DatabaseSync(path);
  try { raw.exec("CREATE TRIGGER unexpected_reminder AFTER INSERT ON payment_reminder_preferences BEGIN SELECT 1; END;"); }
  finally { raw.close(); }
  const reopened = database(path);
  try {
    await assert.rejects(repo(reopened).read('card-a'));
    await assert.rejects(repo(reopened).save(command()));
    assert.equal(await count(reopened), 0);
  } finally { await reopened.close(); }
}));

test('preferences cannot orphan their account and do not post ledger entries', async () => fixture(async (_path, db) => {
  await repo(db).save(command());
  await assert.rejects(db.write(async session => {
    await session.run('DELETE FROM fixture_card_terms WHERE account_id=?', ['card-a']);
    await session.run('DELETE FROM accounts WHERE id=?', ['card-a']);
  }));
  assert.equal((await repo(db).read('card-a')).revision, 1);
  const totals = await db.read(async session => ({
    accounts: (await session.first<{ n: number }>('SELECT COUNT(*) AS n FROM accounts', []))!.n,
    events: (await session.first<{ n: number }>('SELECT COUNT(*) AS n FROM ledger_events', []))!.n,
    entries: (await session.first<{ n: number }>('SELECT COUNT(*) AS n FROM ledger_entries', []))!.n,
    receipts: (await session.first<{ n: number }>('SELECT COUNT(*) AS n FROM account_create_operations', []))!.n,
  }));
  assert.deepEqual(totals, { accounts: 4, events: 0, entries: 0, receipts: 0 });
}));

test('application service joins actual SQLite persistence with observed scheduler recovery across reopen', async () => fixture(async (path, db) => {
  const pending: PendingNotification[] = [];
  let calls = 0, lostResponse = true;
  const compose = (database: Database) => {
    const repository = repo(database);
    const scheduler = createPaymentReminderScheduler({
      async observe(accountId) {
        return { preference: await repository.read(accountId), permission: 'granted', firstDueMonth: '2027-01', monthCount: 1,
          after: { date: '2026-12-31', minutes: 0 }, now: '2026-12-31T00:00:00.000Z', pending: [...pending],
          resolveTrigger: ({ date, minutes }) => date + 'T' + String(Math.floor(minutes / 60)).padStart(2, '0') + ':' +
            String(minutes % 60).padStart(2, '0') + ':00.000Z' };
      },
      async readPermission() { return 'granted'; },
      async requestPermission() { throw new Error('Unexpected prompt'); },
      async schedule(request) {
        const notificationId = 'native-' + (++calls);
        pending.push({ ...request, notificationId });
        if (lostResponse) throw new Error('Synthetic lost schedule response');
        return notificationId;
      },
      async cancel(id) {
        const index = pending.findIndex(row => row.notificationId === id);
        if (index !== -1) pending.splice(index, 1);
      },
    }, 30);
    return createPaymentReminderService(repository, scheduler);
  };
  const first = await compose(db).save(command());
  assert.equal(first.status, 'confirmed');
  assert.deepEqual(first.scheduling, { status: 'retry-required', reason: 'scheduler' });
  assert.equal((await repo(db).read('card-a')).revision, 1);
  assert.equal(pending.length, 1);
  await db.close();
  const reopened = database(path);
  try {
    lostResponse = false;
    const service = compose(reopened);
    const recovered = await service.reconcile('card-a');
    assert.equal(recovered.status, 'observed');
    assert.deepEqual(recovered.scheduling, { status: 'reconciled', permission: 'granted', pending: 2, deferred: 0, unresolved: 0, expired: 0 });
    assert.equal(calls, 2);
    assert.equal((await repo(reopened).read('card-a')).revision, 1);
    const disabled = await service.save({ ...command('card-a', 1, 'disable'), rules: [] });
    assert.equal(disabled.status, 'confirmed');
    assert.equal(disabled.preferences.revision, 2);
    assert.deepEqual(disabled.scheduling, { status: 'reconciled', permission: 'granted', pending: 0, deferred: 0, unresolved: 0, expired: 0 });
    assert.deepEqual(pending, []);
    assert.equal(await count(reopened), 1);
    assert.equal((await repo(reopened).read('card-b')).rules, null);
  } finally { await reopened.close(); }
}));
