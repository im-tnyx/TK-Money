import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createAccountsRoot, type CashRecovery } from '../../src/platform/accounts/accounts-root';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { validateCashForm, type CashFormContext } from '../../src/features/accounts/groups/cash/cash-form';
import { createSyntheticCashIdentityFactory } from '../../src/features/accounts/groups/cash/synthetic-cash-identity';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
const command: CashCreateCommand = { kind: 'cash', name: 'Synthetic Cash', currency: 'INR', openingAmount: '12.34',
  effectiveDate: '2026-12-07', accountId: 'a', operationKey: 'create-a', opening: { eventId: 'event-a', entryId: 'entry-a', operationKey: 'opening-a', recordedAt: '2026-12-07T12:00:00.000Z' } };
const context: CashFormContext = { group: 'cash', draft: { name: command.name, currency: 'INR', openingAmount: command.openingAmount },
  formRevision: 1, moneyRevision: 0, allowedCurrencies: ['INR'], interactionReady: true };
const inputs = { readContext: () => context, prepareIdentity: () => ({ accountId: command.accountId, operationKey: command.operationKey, effectiveDate: command.effectiveDate, opening: command.opening }) };
type Root = ReturnType<typeof createAccountsRoot>;
function ready(root: Root) {
  const state = root.getSnapshot(); assert.equal(state.status, 'ready'); assert.ok(state.runtime); return state.runtime;
}
function recovery(root: Root): CashRecovery {
  const state = root.getSnapshot(); assert.ok(state.status === 'ready' || state.status === 'recovering'); assert.ok(state.recovery); return state.recovery;
}
const memory = () => createSqliteDatabase(async () => driver(':memory:'), CASH_JOURNAL_MIGRATIONS);
async function count(db: ReturnType<typeof memory>, table: 'accounts' | 'ledger_events' | 'account_create_operations' | 'pending_cash_create') {
  return (await db.read(s => s.first<{ n: number }>('SELECT count(*) AS n FROM ' + table, [])))?.n;
}

test('journal root is lazy, inspects before ready and composes the existing Cash editor with persistent acknowledgment', async () => {
  const db = memory(); let factories = 0;
  const root = createAccountsRoot(() => { factories++; return db; }, 'journal');
  assert.equal(factories, 0); assert.equal(root.getSnapshot().status, 'idle');
  try {
    const first = root.initialize(); assert.equal(root.initialize(), first); assert.equal(await first, true); assert.equal(factories, 1);
    const runtime = ready(root); const editor = runtime.attachEditor('route-a', inputs)!;
    assert.ok(editor); assert.equal(await editor.save(context), true); assert.equal(editor.getSnapshot()?.status, 'saved');
    assert.equal(recovery(root).status, 'committed'); assert.equal(await count(db, 'pending_cash_create'), 1);
    assert.equal(runtime.list.getSnapshot().read.model?.active[0].balance.minorUnits, 1234);
    assert.equal((await root.readCashHistory('a'))?.balance.minorUnits, 1234);
    const committed = recovery(root);
    assert.equal(await root.recoverCash('acknowledge', committed), false);
    assert.equal(editor.release(), true); assert.equal(runtime.attachEditor('route-b', inputs), null);
    assert.equal(await root.recoverCash('cancel', committed), false);
    assert.equal(await root.recoverCash('acknowledge', committed), true);
    assert.equal(await count(db, 'pending_cash_create'), 0); assert.equal(await count(db, 'account_create_operations'), 1);
    assert.equal(await root.recoverCash('acknowledge', committed), false);
    const next = ready(root).attachEditor('route-b', inputs)!; assert.ok(next); assert.equal(next.release(), true);
  } finally { await root.close(); }
});

test('restart with prepared command blocks runtime and only explicit resume posts; acknowledgment opens ready list', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-root-')); const path = join(dir, 'fixture.db');
  const open = () => createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const initial = open(); const db = open(); const root = createAccountsRoot(() => db, 'journal');
  try {
    await createCashJournal(initial).stage(command); await initial.close();
    assert.equal(await root.initialize(), true); assert.equal(root.getSnapshot().status, 'recovering'); assert.equal(root.getSnapshot().runtime, null);
    const prepared = recovery(root); assert.equal(prepared.status, 'prepared'); assert.equal(await count(db, 'accounts'), 0);
    assert.equal(await root.initialize(), true); assert.equal(await count(db, 'accounts'), 0);
    assert.equal(await root.recoverCash('acknowledge', prepared), false);
    const resume = root.recoverCash('resume', prepared); assert.equal(await root.recoverCash('resume', prepared), false); assert.equal(await resume, true);
    const committed = recovery(root); assert.equal(committed.status, 'committed'); assert.equal(root.getSnapshot().runtime, null);
    assert.equal(await count(db, 'accounts'), 1); assert.equal(await count(db, 'ledger_events'), 1);
    assert.equal(await root.recoverCash('cancel', prepared), false);
    assert.equal(await root.recoverCash('acknowledge', committed), true);
    assert.equal(ready(root).list.getSnapshot().read.model?.active[0].account.id, 'a');
    assert.equal(await count(db, 'account_create_operations'), 1);
  } finally { await initial.close(); await root.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('prepared cancellation removes only pending slot and stale actions are rejected', async () => {
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  try {
    await createCashJournal(db).stage(command); await root.initialize(); const pending = recovery(root);
    assert.equal(await root.recoverCash('inspect', pending), true);
    assert.equal(await root.recoverCash('resume', pending), false);
    assert.equal(await root.recoverCash('cancel', recovery(root)), true);
    assert.equal(ready(root).list.getSnapshot().read.status, 'empty');
    assert.equal(await count(db, 'accounts'), 0); assert.equal(await count(db, 'pending_cash_create'), 0);
  } finally { await root.close(); }
});

test('startup committed receipt refreshes before acknowledgment; corrupted journal fails closed', async () => {
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  try {
    const journal = createCashJournal(db); await journal.stage(command); await journal.commit(command);
    await root.initialize(); const committed = recovery(root); assert.equal(committed.status, 'committed');
    await db.write(s => s.run('UPDATE pending_cash_create SET canonical_payload=?', ['{}']));
    assert.equal(await root.recoverCash('acknowledge', committed), false); assert.equal(recovery(root).status, 'unknown');
    assert.equal(await root.recoverCash('inspect', recovery(root)), false);
    assert.equal(root.getSnapshot().runtime, null); assert.equal(await count(db, 'accounts'), 1); assert.equal(await count(db, 'pending_cash_create'), 1);
  } finally { await root.close(); }
});

test('detached failed editor is retired only after explicit inspection and cannot regain a stale lease', async () => {
  let fail = false;
  const db = createSqliteDatabase(async () => {
    const base = driver(':memory:'); return { ...base, run: async (sql, params) => {
      if (fail && sql.startsWith('INSERT INTO accounts(')) throw Error('fixture posting failure');
      return base.run(sql, params);
    } };
  }, CASH_JOURNAL_MIGRATIONS);
  const root = createAccountsRoot(() => db, 'journal');
  try {
    await root.initialize(); const old = ready(root); const editor = old.attachEditor('route-a', inputs)!;
    fail = true; await editor.save(context); assert.equal(editor.getSnapshot()?.status, 'retry-required');
    assert.equal(recovery(root).status, 'unknown'); assert.equal(await count(db, 'accounts'), 0);
    assert.equal(await root.recoverCash('inspect', recovery(root)), false);
    assert.equal(editor.detach(), true); fail = false;
    assert.equal(await root.recoverCash('inspect', recovery(root)), true); assert.equal(recovery(root).status, 'prepared');
    assert.equal(old.attachEditor('route-a', inputs), null); assert.equal(await editor.retrySave(), false);
    assert.equal(await root.recoverCash('resume', recovery(root)), true);
    assert.equal(await root.recoverCash('acknowledge', recovery(root)), true);
    assert.notEqual(ready(root), old); assert.equal(await count(db, 'accounts'), 1);
    await assert.rejects(old.list.refresh());
  } finally { await root.close(); }
});

test('journal mode rejects legacy database and admits only reconciled current lifecycle commands', async () => {
  const wrong = createSqliteDatabase(async () => driver(':memory:'));
  const wrongRoot = createAccountsRoot(() => wrong, 'journal');
  try { assert.equal(await wrongRoot.initialize(), false); assert.equal(recovery(wrongRoot).status, 'unknown'); }
  finally { await wrongRoot.close(); }
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  try {
    await root.initialize(); const runtime = ready(root);
    const editor = runtime.attachEditor('route-a', inputs)!;
    assert.ok(editor); assert.equal(runtime.canManage(), false);
    await editor.save(context);
    const rename = { kind: 'cash.rename' as const, accountId: 'a', expectedName: command.name, name: 'Other' };
    const archive = { kind: 'cash.archive' as const, accountId: 'a', expectedName: 'Other' };
    const revision = runtime.list.getSnapshot().revision;
    assert.equal(await runtime.manage(rename, revision), false);
    assert.ok(editor.release());
    assert.equal(runtime.canManage(), false);
    assert.equal(await runtime.manage(rename, revision), false);
    assert.equal(await root.recoverCash('acknowledge', recovery(root)), true);
    assert.equal(runtime.canManage(), true);
    assert.equal(await runtime.manage(rename, revision), false);
    const fresh = runtime.list.getSnapshot().revision;
    const updating = runtime.manage(rename, fresh);
    assert.equal(runtime.canManage(), false);
    assert.equal(runtime.attachEditor('route-b', inputs), null);
    assert.equal(await runtime.manage(rename, fresh), false);
    assert.equal(await root.close(), false);
    assert.equal(await updating, true);
    assert.equal(runtime.list.getSnapshot().read.model?.active[0].account.name, 'Other');
    assert.deepEqual(runtime.list.getSnapshot().management, { status: 'settled', outcome: 'updated', refresh: 'success' });
    assert.equal(await runtime.manage(archive, runtime.list.getSnapshot().revision), true);
    assert.deepEqual(runtime.list.getSnapshot().management, { status: 'settled', outcome: 'nonzero-balance', refresh: 'success' });
    assert.equal((await root.readCashHistory('a'))?.balance.minorUnits, 1234);
    assert.equal(await count(db, 'account_create_operations'), 1);
    assert.equal(await count(db, 'ledger_events'), 1);
    assert.equal(await root.close(), true);
    assert.equal(runtime.canManage(), false);
    assert.equal(await runtime.manage(rename, runtime.list.getSnapshot().revision), false);
    assert.equal(runtime.attachEditor('route-b', inputs), null);
  } finally { await root.close(); }
});

test('releasing an editor enables recovery and busy list/history work disables it until settlement', async () => {
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  const observed: boolean[] = [];
  const stop = root.subscribeRecovery(() => observed.push(root.getRecoveryBlocked()));
  const stopThrowing = root.subscribeRecovery(() => { throw Error('observer'); });
  try {
    await root.initialize(); const runtime = ready(root);
    const editor = runtime.attachEditor('route-a', inputs)!;
    await editor.save(context);
    const committed = recovery(root); const beforeRelease = root.getSnapshot();
    assert.equal(root.getRecoveryBlocked(), true);
    assert.deepEqual(observed, []);
    assert.equal(await root.recoverCash('acknowledge', committed), false);
    assert.equal(editor.release(), true);
    assert.equal(root.getSnapshot(), beforeRelease);
    assert.equal(root.getRecoveryBlocked(), false);
    assert.deepEqual(observed, [false]);

    const list = runtime.list.refresh();
    assert.equal(root.getRecoveryBlocked(), true);
    assert.equal(await root.recoverCash('acknowledge', committed), false);
    await list;
    assert.equal(root.getRecoveryBlocked(), false);

    const history = root.readCashHistory('a');
    assert.equal(root.getRecoveryBlocked(), true);
    assert.equal(await root.recoverCash('acknowledge', committed), false);
    assert.equal((await history)?.balance.minorUnits, 1234);
    assert.equal(root.getRecoveryBlocked(), false);

    assert.equal(await root.recoverCash('acknowledge', committed), true);
    assert.equal(root.getRecoveryBlocked(), true);
    assert.deepEqual(observed, [false, true, false, true, false, true]);
    assert.equal(await count(db, 'accounts'), 1);
    assert.equal(await count(db, 'account_create_operations'), 1);
  } finally { stop(); stopThrowing(); await root.close(); }
});

test('startup and explicit inspection publish recovery availability after work settles', async () => {
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  const observed: boolean[] = [];
  const stop = root.subscribeRecovery(() => observed.push(root.getRecoveryBlocked()));
  try {
    await createCashJournal(db).stage(command);
    const start = root.initialize();
    assert.equal(root.getRecoveryBlocked(), true);
    assert.equal(await start, true);
    const prepared = recovery(root);
    assert.equal(root.getRecoveryBlocked(), false);
    assert.deepEqual(observed, [false]);

    const inspection = root.recoverCash('inspect', prepared);
    assert.equal(root.getRecoveryBlocked(), true);
    assert.equal(await root.recoverCash('resume', prepared), false);
    assert.equal(await inspection, true);
    assert.equal(root.getRecoveryBlocked(), false);
    assert.deepEqual(observed, [false, true, false]);
    assert.equal(await root.recoverCash('resume', prepared), false);
    assert.equal(await count(db, 'accounts'), 0);
    stop();
    assert.equal(await root.recoverCash('cancel', recovery(root)), true);
    assert.deepEqual(observed, [false, true, false]);
  } finally { stop(); await root.close(); }
});

test('detached in-flight editor keeps recovery blocked until settlement and cannot affect replacement runtime', async () => {
  let entered!: () => void; let resume!: () => void;
  const posting = new Promise<void>(resolve => { entered = resolve; });
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const db = createSqliteDatabase(async () => {
    const base = driver(':memory:');
    return { ...base, run: async (sql, params) => {
      if (sql.startsWith('INSERT INTO accounts(')) { entered(); await gate; }
      return base.run(sql, params);
    } };
  }, CASH_JOURNAL_MIGRATIONS);
  const root = createAccountsRoot(() => db, 'journal');
  const observed: boolean[] = [];
  const stop = root.subscribeRecovery(() => observed.push(root.getRecoveryBlocked()));
  try {
    await root.initialize(); const old = ready(root); const editor = old.attachEditor('route-a', inputs)!;
    const saving = editor.save(context);
    await Promise.race([posting, saving.then(() => { throw Error('posting did not start'); })]);
    assert.equal(editor.detach(), true);
    assert.equal(root.getRecoveryBlocked(), true);
    assert.equal(await root.recoverCash('inspect', recovery(root)), false);
    resume(); await saving;
    assert.equal(root.getRecoveryBlocked(), false);
    assert.deepEqual(observed, [false]);
    assert.equal(await root.recoverCash('acknowledge', recovery(root)), true);
    assert.notEqual(ready(root), old);
    assert.equal(await editor.retrySave(), false);
    const before = [...observed];
    await assert.rejects(old.list.refresh());
    assert.deepEqual(observed, before);
    assert.equal(await count(db, 'accounts'), 1);
    assert.equal(await count(db, 'account_create_operations'), 1);
  } finally { resume(); stop(); await root.close(); }
});

test('synthetic identity factory fixes local date and UTC timestamp at preparation and separates purposes', () => {
  const now = new Date(2026, 11, 7, 23, 59, 59, 999);
  const identities = createSyntheticCashIdentityFactory(() => now);
  const id = identities.editorId();
  const nonzero = validateCashForm(context);
  const zero = validateCashForm({ ...context, draft: { ...context.draft!, openingAmount: '0' } });
  assert.ok(nonzero.ok && zero.ok);
  const first = identities.prepareIdentity(nonzero.value);
  const second = identities.prepareIdentity(zero.value);
  assert.equal(first.effectiveDate, '2026-12-07');
  assert.equal(first.opening?.recordedAt, now.toISOString());
  assert.ok(first.opening);
  assert.equal(new Set([id, first.accountId, first.operationKey, first.opening.eventId,
    first.opening.entryId, first.opening.operationKey, second.accountId, second.operationKey]).size, 8);
  assert.equal(second.opening, null);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.opening));
  assert.throws(() => createSyntheticCashIdentityFactory(() => new Date(NaN)).prepareIdentity(nonzero.value));
});

test('synthetic editor identity and live draft bind to the journal without duplicate or wrong-group posting', async () => {
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  const fixed = () => new Date(2026, 11, 7, 12);
  const identity = createSyntheticCashIdentityFactory(fixed);
  let live = { ...context, interactionReady: false };
  try {
    await root.initialize(); const runtime = ready(root);
    const editor = runtime.attachEditor(identity.editorId(), {
      readContext: () => live, prepareIdentity: identity.prepareIdentity,
    })!;
    assert.ok(editor);
    await editor.save(context);
    assert.equal(editor.getSnapshot()?.status, 'invalid');
    assert.equal(await count(db, 'accounts'), 0);
    live = { ...context, group: 'bank' };
    await editor.save(context);
    assert.equal(await count(db, 'accounts'), 0);
    live = { ...context };
    await editor.save(context);
    assert.equal(editor.getSnapshot()?.status, 'saved');
    const committed = recovery(root);
    assert.equal(committed.status, 'committed');
    assert.ok(committed.status === 'committed');
    assert.match(committed.accountId, /^account:synthetic-c1j:/);
    assert.equal((await root.readCashHistory(committed.accountId))?.balance.minorUnits, 1234);
    assert.equal(await editor.save(context), false);
    assert.equal(await root.recoverCash('acknowledge', committed), false);
    assert.equal(editor.release(), true);
    assert.equal(await root.recoverCash('acknowledge', committed), true);

    const zero: CashFormContext = { ...context, draft: { ...context.draft!, name: 'Empty synthetic Cash', openingAmount: '0' } };
    live = { ...zero };
    const next = ready(root).attachEditor(identity.editorId(), {
      readContext: () => live, prepareIdentity: identity.prepareIdentity,
    })!;
    assert.ok(next);
    await next.save(zero);
    assert.equal(next.getSnapshot()?.status, 'saved');
    assert.ok(next.release());
    assert.equal(await root.recoverCash('acknowledge', recovery(root)), true);
    assert.equal(await count(db, 'accounts'), 2);
    assert.equal(await count(db, 'ledger_events'), 1);

    // Simulate a JS restart with exactly the same test clock and sequence.
    // Permanent receipts reject a reused identity, even for an identical draft.
    const reused = createSyntheticCashIdentityFactory(fixed);
    live = { ...context };
    const collision = ready(root).attachEditor(reused.editorId(), {
      readContext: () => live, prepareIdentity: reused.prepareIdentity,
    })!;
    assert.ok(collision);
    await collision.save(context);
    assert.equal(collision.getSnapshot()?.status, 'retry-required');
    assert.equal(recovery(root).status, 'unknown');
    assert.ok(collision.detach());
    assert.equal(await root.recoverCash('inspect', recovery(root)), true);
    assert.equal(await count(db, 'accounts'), 2);
    assert.equal(await count(db, 'ledger_events'), 1);
    assert.equal(await count(db, 'account_create_operations'), 2);
    assert.equal(await count(db, 'pending_cash_create'), 0);
  } finally { await root.close(); }
});

test('blank Cash opening persists explicit zero through the journal and acknowledgment without a ledger movement', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-blank-cash-')); const path = join(dir, 'fixture.db');
  const open = () => createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const db = open(); const root = createAccountsRoot(() => db, 'journal');
  const blank: CashFormContext = { ...context, draft: { ...context.draft!, name: 'Blank Cash', openingAmount: '' } };
  const identity = createSyntheticCashIdentityFactory(() => new Date(2026, 11, 7, 12));
  let reopened: Root | undefined;
  try {
    await root.initialize();
    const editor = ready(root).attachEditor(identity.editorId(), { readContext: () => blank, prepareIdentity: identity.prepareIdentity })!;
    assert.ok(editor); await editor.save(blank);
    assert.equal(editor.getSnapshot()?.status, 'saved');
    const committed = recovery(root); assert.ok(committed.status === 'committed');
    assert.equal(committed.command.openingAmount, '0.00'); assert.equal(committed.command.opening, null);
    assert.equal(await editor.save(blank), false); assert.ok(editor.release());
    assert.equal(await count(db, 'accounts'), 1); assert.equal(await count(db, 'ledger_events'), 0);
    assert.equal(await count(db, 'account_create_operations'), 1); assert.equal(await count(db, 'pending_cash_create'), 1);
    assert.equal(await root.close(), true);
    const nextDb = open(); reopened = createAccountsRoot(() => nextDb, 'journal');
    assert.equal(await reopened.initialize(), true);
    const pending = recovery(reopened); assert.ok(pending.status === 'committed');
    assert.equal(pending.accountId, committed.accountId); assert.equal(pending.command.openingAmount, '0.00');
    assert.equal(await reopened.recoverCash('acknowledge', pending), true);
    const history = await reopened.readCashHistory(committed.accountId);
    assert.equal(history?.balance.minorUnits, 0); assert.deepEqual(history?.movements, []);
    assert.equal(await count(nextDb, 'accounts'), 1); assert.equal(await count(nextDb, 'ledger_events'), 0);
    assert.equal(await count(nextDb, 'account_create_operations'), 1); assert.equal(await count(nextDb, 'pending_cash_create'), 0);
    const entries = await nextDb.read(s => s.first<{ n: number }>('SELECT count(*) AS n FROM ledger_entries', []));
    assert.equal(entries?.n, 0);
  } finally { await root.close(); await reopened?.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('a durable pending slot unseen by the root blocks lifecycle and requires explicit recovery inspection', async () => {
  const db = memory(); const root = createAccountsRoot(() => db, 'journal');
  try {
    const journal = createCashJournal(db);
    await journal.stage(command); await journal.commit(command); await journal.acknowledge(command);
    await root.initialize(); const runtime = ready(root);
    const next: CashCreateCommand = { ...command, accountId: 'b', operationKey: 'create-b', openingAmount: '0', opening: null };
    await journal.stage(next);
    const rename = { kind: 'cash.rename' as const, accountId: 'a', expectedName: command.name, name: 'Other' };
    assert.equal(await runtime.manage(rename, runtime.list.getSnapshot().revision), true);
    assert.deepEqual(runtime.list.getSnapshot().management, { status: 'settled', outcome: 'uncertain', refresh: 'success' });
    assert.equal(runtime.list.getSnapshot().read.model?.active[0].account.name, command.name);
    assert.equal(recovery(root).status, 'unknown');
    assert.equal(runtime.canManage(), false);
    assert.equal(runtime.attachEditor('route-b', inputs), null);
    assert.equal(await runtime.manage(rename, runtime.list.getSnapshot().revision), false);
    assert.equal(await root.recoverCash('inspect', recovery(root)), true);
    assert.equal(recovery(root).status, 'prepared');
    assert.equal(await count(db, 'accounts'), 1);
    assert.equal(await root.recoverCash('cancel', recovery(root)), true);
    assert.equal(await ready(root).manage(rename, ready(root).list.getSnapshot().revision), true);
    assert.equal(ready(root).list.getSnapshot().read.model?.active[0].account.name, 'Other');
  } finally { await root.close(); }
});

test('failed lifecycle update rolls back, blocks new writes and never automatically retries on inspection', async () => {
  let fail = true; let updates = 0;
  const db = createSqliteDatabase(async () => {
    const base = driver(':memory:');
    return { ...base, run: async (sql, params) => {
      const result = await base.run(sql, params);
      if (sql.startsWith('UPDATE accounts SET')) {
        updates++; if (fail) throw Error('fixture lifecycle failure');
      }
      return result;
    } };
  }, CASH_JOURNAL_MIGRATIONS);
  const root = createAccountsRoot(() => db, 'journal');
  try {
    const journal = createCashJournal(db);
    await journal.stage(command); await journal.commit(command); await journal.acknowledge(command);
    await root.initialize(); const runtime = ready(root);
    const rename = { kind: 'cash.rename' as const, accountId: 'a', expectedName: command.name, name: 'Other' };
    await runtime.manage(rename, runtime.list.getSnapshot().revision);
    assert.equal(updates, 1);
    assert.equal(recovery(root).status, 'unknown');
    assert.equal(runtime.list.getSnapshot().read.model?.active[0].account.name, command.name);
    assert.equal(runtime.canManage(), false);
    fail = false;
    assert.equal(await root.recoverCash('inspect', recovery(root)), true);
    assert.equal(updates, 1);
    assert.equal(ready(root).list.getSnapshot().read.model?.active[0].account.name, command.name);
    await ready(root).manage(rename, ready(root).list.getSnapshot().revision);
    assert.equal(updates, 2);
    assert.equal(ready(root).list.getSnapshot().read.model?.active[0].account.name, 'Other');
  } finally { await root.close(); }
});
