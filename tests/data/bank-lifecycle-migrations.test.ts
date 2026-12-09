import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSharedAccountJournal, type SharedCreateCommand } from '../../src/data/accounts/shared-account-journal';
import { ACCOUNT_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/account-journal-migrations';
import { BANK_LIFECYCLE_MIGRATIONS } from '../../src/data/sqlite/bank-lifecycle-migrations';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createGuardedBankLifecycleFixtureDatabase, createGuardedSharedAccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

function driver(path: string, afterDdl?: (sql: string) => void): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); afterDdl?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const opening = (id: string) => ({ eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' });
const bank = (id: string): BankCreateCommand => ({ kind: 'bank', accountId: id, name: 'Synthetic Bank', currency: 'INR',
  openingAmount: '-12.34', operationKey: 'create:' + id, effectiveDate: '2026-12-08', opening: opening(id),
  paymentModes: [{ id: id + ':upi', kind: 'upi', name: 'Daily' }, { id: id + ':cheque', kind: 'cheque', name: 'Cheque' }] });
const cash = (id: string): CashCreateCommand => ({ kind: 'cash', accountId: id, name: 'Synthetic Cash', currency: 'INR',
  openingAmount: '0.00', operationKey: 'create:' + id, effectiveDate: '2026-12-08', opening: null });
const tables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'bank_payment_modes', 'bank_create_evidence', 'pending_account_create'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
const version = (db: Database) => db.read(async s => (await s.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version);
const schema = (db: Database) => db.read(s => s.all('SELECT name,type,sql FROM sqlite_schema ORDER BY name', []));
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-bank-v4-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function save(db: Database, command: SharedCreateCommand) {
  const journal = createSharedAccountJournal(db);
  await journal.stage(command); await journal.commit(command); await journal.list(); await journal.acknowledge(command);
}
const identityRows = (db: Database) => db.read(s => s.all<{ mode_id: string; account_id: string; owner_type: string }>('SELECT mode_id,account_id,owner_type FROM bank_mode_identities ORDER BY mode_id', []));
const operations = (db: Database) => db.read(s => s.all('SELECT * FROM bank_lifecycle_operations ORDER BY account_id,sequence', []));

test('fresh guarded V4 has empty immutable evidence and keeps existing migration objects', async () => {
  const db = createGuardedBankLifecycleFixtureDatabase(async () => driver(':memory:'));
  try {
    assert.deepEqual(BANK_LIFECYCLE_MIGRATIONS.slice(0, 3), ACCOUNT_JOURNAL_MIGRATIONS);
    assert.equal(await version(db), 4);
    assert.deepEqual(await rows(db), tables.map(() => []));
    assert.deepEqual(await identityRows(db), []);
    assert.deepEqual(await operations(db), []);
    await assert.rejects(createSharedAccountJournal(db).inspect());
  } finally { await db.close(); }
});

test('V3 mixed upgrade preserves original receipt, history and mode bytes across reopen', async () => fixture(async path => {
  const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
  const v4 = createGuardedBankLifecycleFixtureDatabase(async () => driver(path));
  try {
    await save(v3, bank('bank')); await save(v3, cash('cash'));
    await createSharedAccountJournal(v3).manageCash({ kind: 'cash.archive', accountId: 'cash', expectedName: 'Synthetic Cash' });
    const before = await rows(v3);
    await v3.close();
    assert.equal(await version(v4), 4);
    assert.deepEqual(await rows(v4), before);
    assert.deepEqual((await identityRows(v4)).map(row => ({ ...row })), [{ mode_id: 'bank:cheque', account_id: 'bank', owner_type: 'bank' },
      { mode_id: 'bank:upi', account_id: 'bank', owner_type: 'bank' }]);
    assert.deepEqual(await operations(v4), []);
    await v4.close();
    await assert.rejects(v3.initialize(), code('unsupported-schema'));
    assert.equal(await version(v4), 4); assert.deepEqual(await rows(v4), before);
  } finally { await v3.close(); await v4.close(); }
}));

for (const kind of ['cash', 'bank'] as const) {
  for (const phase of ['prepared', 'committed'] as const) {
    test('guarded and raw V4 migration defer V3 ' + kind + ' ' + phase + ' recovery without changing bytes', async () => fixture(async path => {
      const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
      const v4 = createGuardedBankLifecycleFixtureDatabase(async () => driver(path));
      const raw = createSqliteDatabase(async () => driver(path), BANK_LIFECYCLE_MIGRATIONS);
      const journal = createSharedAccountJournal(v3); const command = kind === 'bank' ? bank('pending') : cash('pending');
      try {
        await journal.stage(command); if (phase === 'committed') await journal.commit(command);
        const before = await rows(v3), ddl = await schema(v3), state = await journal.inspect();
        await v3.close();
        await assert.rejects(v4.initialize(), code('migration-pending'));
        await assert.rejects(raw.initialize());
        assert.equal(await version(v3), 3); assert.deepEqual(await rows(v3), before);
        assert.deepEqual(await schema(v3), ddl); assert.deepEqual(await journal.inspect(), state);
        if (phase === 'prepared') await journal.cancel(command);
        else { await journal.list(); await journal.acknowledge(command); }
        const resolved = await rows(v3); await v3.close();
        assert.equal(await version(v4), 4); assert.deepEqual(await rows(v4), resolved);
      } finally { await v3.close(); await v4.close(); await raw.close(); }
    }));
  }
}

test('V2 is not silently opened by V4 fixture; existing V3 path remains available', async () => fixture(async path => {
  const v2 = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const v4 = createGuardedBankLifecycleFixtureDatabase(async () => driver(path));
  const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
  try {
    assert.equal(await version(v2), 2); const ddl = await schema(v2); await v2.close();
    await assert.rejects(v4.initialize(), code('unsupported-schema'));
    assert.equal(await version(v2), 2); assert.deepEqual(await schema(v2), ddl); await v2.close();
    assert.equal(await version(v3), 3); await v3.close(); assert.equal(await version(v4), 4);
  } finally { await v2.close(); await v3.close(); await v4.close(); }
}));

test('injected failure after V4 DDL rolls back schema, version, old records and mode identity backfill', async () => fixture(async path => {
  const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
  const v4 = createGuardedBankLifecycleFixtureDatabase(async () => driver(path, sql => {
    if (sql.includes('CREATE TABLE bank_lifecycle_operations')) throw new Error('Synthetic migration interruption');
  }));
  try {
    await save(v3, bank('bank')); const before = await rows(v3), ddl = await schema(v3); await v3.close();
    await assert.rejects(v4.initialize(), code('transaction'));
    assert.equal(await version(v3), 3); assert.deepEqual(await rows(v3), before); assert.deepEqual(await schema(v3), ddl);
  } finally { await v3.close(); await v4.close(); }
}));

test('corrupt V3 creation metadata refuses migration, without repairing or discarding the file', async () => fixture(async path => {
  const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
  const v4 = createGuardedBankLifecycleFixtureDatabase(async () => driver(path));
  try {
    await save(v3, bank('bank')); await v3.close();
    const raw = new DatabaseSync(path);
    try { raw.exec("UPDATE bank_payment_modes SET nickname='Corrupt fixture' WHERE mode_id='bank:upi'"); } finally { raw.close(); }
    await assert.rejects(v4.initialize());
    const retained = new DatabaseSync(path);
    try {
      assert.equal(retained.prepare('PRAGMA user_version').get()?.user_version, 3);
      assert.equal(retained.prepare("SELECT nickname FROM bank_payment_modes WHERE mode_id='bank:upi'").get()?.nickname, 'Corrupt fixture');
    } finally { retained.close(); }
  } finally { await v3.close(); await v4.close(); }
}));

// Raw V4 DDL fixtures below intentionally do not assert valid lifecycle replay.
async function seedRawV4(path: string) {
  const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
  try { await save(v3, bank('bank')); await save(v3, bank('other')); await save(v3, cash('cash')); }
  finally { await v3.close(); }
  const db = createSqliteDatabase(async () => driver(path), BANK_LIFECYCLE_MIGRATIONS);
  await db.initialize(); return db;
}
function receipt(db: Database, key: string, sequence: number, expected: number, result: number, kind = 'bank.rename',
  outcome = 'updated', owner = 'bank', replace = false) {
  return db.write(s => s.run((replace ? 'INSERT OR REPLACE' : 'INSERT') + ' INTO bank_lifecycle_operations VALUES (?,?,?,?,?,?,?,?,?,?)',
    [key, owner, 'bank', sequence, 1, kind, '{}', expected, result, outcome]));
}

test('V4 receipt DDL enforces append order, revision, Bank ownership, key uniqueness and immutable rows', async () => fixture(async path => {
  const db = await seedRawV4(path);
  const guarded = createGuardedBankLifecycleFixtureDatabase(async () => driver(path));
  try {
    await receipt(db, 'op1', 1, 0, 1);
    await receipt(db, 'op2', 2, 1, 1, 'bank.rename', 'unchanged');
    await receipt(db, 'op3', 3, 1, 2, 'bank.mode.edit');
    const before = await operations(db);
    for (const [key, seq, expected, result] of [['op1',4,2,3], ['gap',5,2,3], ['stale',4,1,2],
      ['create:bank',4,2,3], ['opening:bank',4,2,3]] as const) await assert.rejects(receipt(db,key,seq,expected,result));
    await assert.rejects(receipt(db,'replace',4,2,2,'bank.archive','unchanged'));
    await assert.rejects(receipt(db,'wrong-owner',1,0,1,'bank.rename','updated','cash'));
    await assert.rejects(receipt(db,'op1',4,2,3,'bank.rename','updated','bank',true));
    await assert.rejects(receipt(db,'replace-sequence',1,0,1,'bank.rename','updated','bank',true));
    for (const sql of ["UPDATE bank_lifecycle_operations SET command_json='changed'", 'DELETE FROM bank_lifecycle_operations',
      "UPDATE ledger_events SET operation_key='op1' WHERE operation_key='opening:bank'",
      "UPDATE account_create_operations SET operation_key='op1' WHERE operation_key='create:cash'"]) {
      await assert.rejects(db.write(s => s.run(sql, [])));
    }
    await assert.rejects(db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,2,'cash','op1','{}',1,'{}','prepared',NULL)", [])));
    await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,2,'cash','pending','{}',1,'{}','prepared',NULL)", []));
    await assert.rejects(receipt(db,'blocked',4,2,3));
    await db.write(s => s.run('DELETE FROM pending_account_create', []));
    assert.deepEqual(await operations(db), before);
    await db.close();
    // C3f2 must not reopen unverified receipt contents as admitted state.
    await assert.rejects(guarded.initialize());
  } finally { await db.close(); await guarded.close(); }
}));

test('V4 mode registry backfills and permanently reserves deleted identities, including cross-account reuse and REPLACE', async () => fixture(async path => {
  const db = await seedRawV4(path);
  try {
    const before = await identityRows(db);
    assert.equal(before.length, 4);
    await db.write(s => s.run("DELETE FROM bank_payment_modes WHERE mode_id='bank:upi'", []));
    assert.deepEqual(await identityRows(db), before);
    for (const sql of ["INSERT INTO bank_payment_modes VALUES ('bank:upi','other','bank','upi','Daily',2)",
      "INSERT OR REPLACE INTO bank_payment_modes VALUES ('replacement','bank','bank','upi','Daily',1)",
      "INSERT OR REPLACE INTO bank_mode_identities VALUES ('bank:upi','other','bank')",
      'DELETE FROM bank_mode_identities', "UPDATE bank_mode_identities SET account_id='other'"]) {
      await assert.rejects(db.write(s => s.run(sql, [])));
    }
    await db.write(s => s.run("INSERT INTO bank_payment_modes VALUES ('new-mode','bank','bank','upi','New',0)", []));
    assert.equal((await identityRows(db)).length, 5);
    await assert.rejects(db.write(s => s.run("UPDATE OR REPLACE bank_payment_modes SET position=1 WHERE mode_id='new-mode'", [])));
    await db.close(); assert.equal((await identityRows(db)).length, 5);
  } finally { await db.close(); }
}));
