import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { createGuardedAccountUpgradeDatabase } from '../../src/data/sqlite/account-upgrade';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
const version = (db: Database) => db.read(async s => (await s.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version);
const cash = (id: string, zero = false): CashCreateCommand => ({ kind: 'cash', name: 'Synthetic', currency: 'INR', openingAmount: zero ? '0.00' : '12.50',
  effectiveDate: '2026-12-08', operationKey: 'create:' + id, accountId: id, opening: zero ? null : { eventId: 'event:' + id,
    entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' } });
const rows = (db: Database) => db.read(async s => Promise.all(['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations'].map(table =>
  s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-guarded-v3-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function saved(db: Database, command: CashCreateCommand) {
  const journal = createCashJournal(db);
  await journal.stage(command); await journal.commit(command); await journal.acknowledge(command);
}

test('guarded fresh V0 migrates and reopens validated V3 without changing financial history', async () => fixture(async path => {
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
  try {
    assert.equal(await version(db), 3);
    assert.deepEqual(await rows(db), [[], [], [], []]);
    await db.close();
    assert.equal(await version(db), 3);
    assert.deepEqual(await rows(db), [[], [], [], []]);
  } finally { await db.close(); }
}));

test('guarded empty V2 upgrade preserves renamed and archived Cash receipts and opening history exactly', async () => fixture(async path => {
  const legacy = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
  try {
    await saved(legacy, cash('old')); await saved(legacy, cash('zero', true));
    await createCashJournal(legacy).manage({ kind: 'cash.rename', accountId: 'old', expectedName: 'Synthetic', name: 'Renamed' });
    await createCashJournal(legacy).manage({ kind: 'cash.archive', accountId: 'zero', expectedName: 'Synthetic' });
    const before = await rows(legacy); await legacy.close();
    assert.equal(await version(db), 3); assert.deepEqual(await rows(db), before);
    await db.close(); await assert.rejects(legacy.initialize(), code('unsupported-schema'));
    assert.deepEqual(await rows(db), before);
  } finally { await legacy.close(); await db.close(); }
}));

for (const phase of ['prepared', 'committed'] as const) {
  test('guarded upgrade defers verified V2 ' + phase + ' until explicit recovery', async () => fixture(async path => {
    const legacy = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
    const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
    const journal = createCashJournal(legacy); const command = cash('pending');
    try {
      await journal.stage(command);
      if (phase === 'committed') await journal.commit(command);
      const state = await journal.inspect(); const before = await rows(legacy);
      const slot = await legacy.read(s => s.all('SELECT * FROM pending_cash_create', []));
      await legacy.close();
      await assert.rejects(db.initialize(), code('migration-pending'));
      assert.equal(await version(legacy), 2); assert.deepEqual(await journal.inspect(), state);
      assert.deepEqual(await rows(legacy), before);
      assert.deepEqual(await legacy.read(s => s.all('SELECT * FROM pending_cash_create', [])), slot);
      if (phase === 'prepared') await journal.cancel(command); else await journal.acknowledge(command);
      await legacy.close();
      assert.equal(await version(db), 3); assert.deepEqual(await rows(db), before);
    } finally { await legacy.close(); await db.close(); }
  }));
}

test('corrupt V2 pending slot is not treated as a recoverable valid pending operation', async () => fixture(async path => {
  const legacy = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
  try {
    await createCashJournal(legacy).stage(cash('broken'));
    await legacy.write(s => s.run("UPDATE pending_cash_create SET command_json='{}'", []));
    const slot = await legacy.read(s => s.all('SELECT * FROM pending_cash_create', []));
    await legacy.close();
    await assert.rejects(db.initialize(), code('transaction'));
    assert.equal(await version(legacy), 2);
    assert.deepEqual(await legacy.read(s => s.all('SELECT * FROM pending_cash_create', [])), slot);
  } finally { await legacy.close(); await db.close(); }
}));

for (const defect of ['receipt', 'missing-receipt', 'unexpected-schema', 'wrong-kind', 'opening'] as const) {
  test('guarded V2 preflight rejects ' + defect + ' without schema/version changes', async () => fixture(async path => {
    const legacy = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
    const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
    try {
      await saved(legacy, cash('old'));
      await legacy.write(async s => {
        if (defect === 'receipt') await s.run("UPDATE account_create_operations SET canonical_payload='{}'", []);
        else if (defect === 'missing-receipt') await s.run('DELETE FROM account_create_operations', []);
        else if (defect === 'unexpected-schema') await s.run('CREATE TABLE unexpected_fixture (id INTEGER)', []);
        else if (defect === 'wrong-kind') await s.run("UPDATE accounts SET type='bank'", []);
        else await s.run('UPDATE ledger_entries SET minor_units=1', []);
      });
      const before = await rows(legacy);
      const schema = await legacy.read(s => s.all('SELECT name,sql FROM sqlite_schema ORDER BY name', []));
      await legacy.close();
      await assert.rejects(db.initialize());
      assert.equal(await version(legacy), 2);
      assert.deepEqual(await rows(legacy), before);
      assert.deepEqual(await legacy.read(s => s.all('SELECT name,sql FROM sqlite_schema ORDER BY name', [])), schema);
    } finally { await legacy.close(); await db.close(); }
  }));
}

test('guarded existing V1 is refused, never silently imported', async () => fixture(async path => {
  const v1 = createSqliteDatabase(async () => driver(path));
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
  try {
    assert.equal(await version(v1), 1); await v1.close();
    await assert.rejects(db.initialize(), code('unsupported-schema'));
    assert.equal(await version(v1), 1);
  } finally { await v1.close(); await db.close(); }
}));

test('initialization postflight failure rolls back schema and user_version in the same transaction', async () => fixture(async path => {
  const v1 = createSqliteDatabase(async () => driver(path));
  const db = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS, {
    async beforeMigrations(session, fromVersion) {
      assert.equal(fromVersion, 1);
      assert.equal(await session.first("SELECT name FROM sqlite_schema WHERE name='pending_cash_create'", []), null);
    },
    async afterMigrations(session, toVersion) {
      assert.equal(toVersion, 2);
      assert.ok(await session.first("SELECT name FROM sqlite_schema WHERE name='pending_cash_create'", []));
      throw new SqliteFoundationError('unsupported-schema');
    },
  });
  try {
    await v1.initialize(); await v1.close();
    await assert.rejects(db.initialize(), code('unsupported-schema'));
    assert.equal(await version(v1), 1);
    assert.equal(await v1.read(s => s.first("SELECT name FROM sqlite_schema WHERE name='pending_cash_create'", [])), null);
  } finally { await v1.close(); await db.close(); }
}));
