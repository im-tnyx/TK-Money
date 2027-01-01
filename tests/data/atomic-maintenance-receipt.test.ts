import assert from 'node:assert/strict';
import test from 'node:test';
import { driver, fixture as sqliteFixture, rows, schema, seedSix, wallet } from '../fixtures/data-backup-financial';
import { captureV11Snapshot } from '../../src/data/backup/snapshot';
import { createSharedV11ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { MAINTENANCE_RECEIPT_SQL } from '../../src/data/sqlite/maintenance-receipt-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type WriteSession } from '../../src/data/sqlite/database';
import { PAYMENT_REMINDER_MIGRATIONS } from '../../src/data/sqlite/payment-reminder-migrations';
import { migrateDisposableV11ToV12, paymentReminderBackupSchema, verifyMaintenanceV12Schema,
  verifyPaymentRemindersV11Schema } from '../../src/data/sqlite/account-upgrade';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import type { MaintenanceIntent } from '../../src/data/maintenance/coordinator';
import { maintenanceReceipt, validateMaintenanceReceipt, runIsolatedMaintenanceTransaction,
  reconcileIsolatedMaintenanceReceipt, type IsolatedMaintenancePort, type MaintenanceDatabaseIdentity,
  type MaintenanceReceipt } from '../../src/data/maintenance/atomic-receipt';

const identity: MaintenanceDatabaseIdentity = { databaseId: 'synthetic-v11', generation: 3, sourceDigest: 'b'.repeat(64) };
const intent: MaintenanceIntent = { version: 1, id: 'a'.repeat(32), scope: 'synthetic-scope', kind: 'reset-financial', phase: 'database',
  createdAt: '2026-12-13T00:00:00.000Z', sourceDigest: identity.sourceDigest, targetDigest: 'c'.repeat(64), artifactId: null,
  preferences: BACKUP_PREFERENCE_KEYS.map(key => [key, null] as const) };

/** Transactional memory fixture, not SQLite or a production receipt issuer. */
function fixture() {
  let state = { identity: { ...identity }, mutations: 0, receipts: new Map<string, MaintenanceReceipt>() };
  let queue = Promise.resolve();
  let fault: 'none' | 'apply' | 'receipt' | 'commit' | 'lost-response' = 'none';
  let active: typeof state | null = null;
  const session = Object.freeze({}) as WriteSession;
  const port: IsolatedMaintenancePort = {
    async write<T>(work: (s: WriteSession) => Promise<T>): Promise<T> {
      const previous = queue; let release!: () => void;
      queue = new Promise<void>(resolve => { release = resolve; });
      await previous;
      active = { identity: { ...state.identity }, mutations: state.mutations, receipts: new Map(state.receipts) };
      try {
        const result = await work(session);
        if (fault === 'commit') throw new SqliteFoundationError('transaction'); // Definitive simulated rollback.
        state = active;
        if (fault === 'lost-response') throw new SqliteFoundationError('rollback'); // Commit known only to fixture.
        return result;
      } catch (error) {
        if (error instanceof SqliteFoundationError) throw error;
        throw new SqliteFoundationError('transaction'); // Simulated successful rollback.
      } finally { active = null; release(); }
    },
    async read<T>(work: (s: Pick<WriteSession, 'first' | 'all'>) => Promise<T>): Promise<T> {
      await queue; return work(session);
    },
    async observe(s) { assert.equal(s, session); return { ...(active ?? state).identity }; },
    async receipt(s, id) { assert.equal(s, session); return (active ?? state).receipts.get(id) ?? null; },
    async applySynthetic(s, operation) {
      assert.equal(s, session); assert.ok(active);
      active.mutations++; active.identity.sourceDigest = operation.targetDigest;
      if (fault === 'apply') throw Error('synthetic apply failure');
    },
    async persistReceipt(s, receipt) {
      assert.equal(s, session); assert.ok(active);
      if (fault === 'receipt') throw Error('synthetic receipt failure');
      active.receipts.set(receipt.operationId, receipt);
    },
  };
  return { port, setFault: (value: typeof fault) => { fault = value; },
    snapshot: () => ({ mutations: state.mutations, receipts: new Map(state.receipts), identity: { ...state.identity } }),
    setIdentity: (value: Partial<MaintenanceDatabaseIdentity>) => { state.identity = { ...state.identity, ...value }; },
    corrupt: (receipt: MaintenanceReceipt) => { state.receipts.set(receipt.operationId, receipt); } };
}

test('exact V11 synthetic SQLite schema and user_version contain no maintenance receipt slot', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'), PAYMENT_REMINDER_MIGRATIONS);
  try {
    await db.initialize();
    await db.read(async session => {
      await verifyPaymentRemindersV11Schema(session);
      assert.equal((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version, 11);
      const actual = await session.all<{ name: string }>("SELECT name FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_'", []);
      assert.deepEqual(actual.map(row => row.name).sort(), paymentReminderBackupSchema().map(row => row.name).sort());
      assert.equal(actual.some(row => /maintenance_receipt/i.test(row.name)), false);
    });
  } finally { await db.close(); }
});

test('standalone Restore rechecks all receipt fields independent of property order', async () => {
  const f = fixture();
  const restore = { ...intent, kind: 'restore' as const, artifactId: 'd'.repeat(32) };
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, restore, identity), 'committed');
  const { artifactId, ...fields } = maintenanceReceipt(restore, identity);
  f.corrupt({ artifactId, ...fields });
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, maintenanceReceipt(restore, identity)), 'committed');
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, restore, identity), 'already-committed');
  f.corrupt({ artifactId: 'e'.repeat(32), ...fields });
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, maintenanceReceipt(restore, identity)), 'conflict');
  assert.equal(f.snapshot().mutations, 1);
});

test('synthetic transaction commits one mutation and exact bound nonsecret receipt', async () => {
  const f = fixture();
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'committed');
  const committed = f.snapshot(); assert.equal(committed.mutations, 1);
  assert.deepEqual(committed.receipts.get(intent.id), maintenanceReceipt(intent, identity));
  assert.deepEqual(Object.keys(committed.receipts.get(intent.id)!).sort(),
    ['artifactId', 'createdAt', 'databaseId', 'generation', 'kind', 'operationId', 'scope', 'sourceDigest', 'status', 'targetDigest', 'version'].sort());
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, maintenanceReceipt(intent, identity)), 'committed');
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'already-committed');
  assert.equal(f.snapshot().mutations, 1);
});

for (const fault of ['apply', 'receipt', 'commit'] as const) test('synthetic ' + fault + ' failure rolls back mutation and receipt', async () => {
  const f = fixture(); f.setFault(fault);
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'rolled-back');
  assert.equal(f.snapshot().mutations, 0); assert.equal(f.snapshot().receipts.size, 0);
});

test('response loss after synthetic commit remains unknown until read-only receipt reconciliation', async () => {
  const f = fixture(); f.setFault('lost-response');
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'unknown');
  assert.equal(f.snapshot().mutations, 1);
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, maintenanceReceipt(intent, identity)), 'committed');
  assert.equal(f.snapshot().mutations, 1); // Reconciliation never dispatches another mutation.
});

test('synthetic interruption before commit leaves neither mutation nor receipt', async () => {
  const f = fixture(); f.setFault('apply');
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'rolled-back');
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, maintenanceReceipt(intent, identity)), 'unknown');
  assert.deepEqual({ mutations: f.snapshot().mutations, receipts: f.snapshot().receipts.size }, { mutations: 0, receipts: 0 });
});

test('missing, malformed and conflicting receipt evidence cannot authorize retry', async () => {
  const f = fixture(), expected = maintenanceReceipt(intent, identity);
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, expected), 'unknown');
  f.corrupt({ ...expected, targetDigest: 'd'.repeat(64) });
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, expected), 'conflict');
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'rejected');
  assert.equal(f.snapshot().mutations, 0);
  assert.throws(() => validateMaintenanceReceipt({ ...expected, password: 'forbidden' }));
});

test('same operation ID with different binding is rejected without another mutation', async () => {
  const f = fixture(); assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'committed');
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, { ...intent, targetDigest: 'd'.repeat(64) }, identity), 'rejected');
  assert.equal(f.snapshot().mutations, 1);
});

test('concurrent duplicate requests are serialized by the synthetic transaction port', async () => {
  const f = fixture(); const results = await Promise.all([
    runIsolatedMaintenanceTransaction(f.port, intent, identity), runIsolatedMaintenanceTransaction(f.port, intent, identity)]);
  assert.deepEqual(results, ['committed', 'already-committed']); assert.equal(f.snapshot().mutations, 1);
});

test('stale database identity, generation or source digest rejects before mutation', async () => {
  for (const changed of [{ databaseId: 'other' }, { generation: 4 }, { sourceDigest: 'd'.repeat(64) }]) {
    const f = fixture(); f.setIdentity(changed);
    assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'rejected');
    assert.equal(f.snapshot().mutations, 0);
  }
});

test('changed generation after a committed receipt cannot be accepted as the old database session', async () => {
  const f = fixture(); assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'committed');
  f.setIdentity({ generation: 4 });
  assert.equal(await runIsolatedMaintenanceTransaction(f.port, intent, identity), 'rejected');
  assert.equal(await reconcileIsolatedMaintenanceReceipt(f.port, maintenanceReceipt(intent, identity)), 'conflict');
  assert.equal(f.snapshot().mutations, 1);
});

// Stage A uses real, disposable file-backed SQLite. Never select an application path.
const financialTables = paymentReminderBackupSchema().filter(row => row.type === 'table').map(row => row.name);
const migrate = (connection: SqliteDriver) =>
  migrateDisposableV11ToV12({ kind: 'disposable-synthetic', maintenance: 'idle', driver: connection });

async function reopen(path: string, work: (connection: SqliteDriver) => Promise<void>) {
  const connection = driver(path);
  try {
    await connection.exec('PRAGMA foreign_keys = ON');
    await work(connection);
  } finally { await connection.close(); }
}

async function classify(path: string) {
  let state: 'V11' | 'V12' | 'invalid' = 'invalid';
  await reopen(path, async connection => {
    const version = (await connection.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
    try {
      if (version === 11) { await verifyPaymentRemindersV11Schema(connection); state = 'V11'; }
      if (version === 12) { await verifyMaintenanceV12Schema(connection); state = 'V12'; }
    } catch (error) {
      if (!(error instanceof SqliteFoundationError) || error.code !== 'unsupported-schema') throw error;
    }
  });
  return state as 'V11' | 'V12' | 'invalid';
}

async function emptyV11(path: string) {
  const db = createSqliteDatabase(async () => driver(path), PAYMENT_REMINDER_MIGRATIONS);
  try { await db.initialize(); } finally { await db.close(); }
}

for (const populated of [false, true]) test('Stage A migrates and reopens ' + (populated ? 'six groups with archive and reminders' : 'empty V11'), () =>
  sqliteFixture(async path => {
    if (populated) await seedSix(path); else await emptyV11(path);
    const before = schema(path), records = rows(path, financialTables);
    assert.equal(await classify(path), 'V11');
    assert.equal(financialTables.length, 18);
    if (populated) {
      assert.equal(records[financialTables.indexOf('accounts')].length, 7);
      for (const table of ['ledger_events', 'ledger_entries', 'account_create_operations', 'payment_reminder_preferences']) {
        assert.ok(records[financialTables.indexOf(table)].length > 0);
      }
    }
    const log: string[] = [];
    await migrate(driver(path, { afterExec: sql => log.push(sql) }));
    assert.deepEqual(log, ['PRAGMA foreign_keys = ON', 'BEGIN IMMEDIATE', MAINTENANCE_RECEIPT_SQL, 'PRAGMA user_version = 12', 'COMMIT']);
    assert.equal(await classify(path), 'V12');
    const after = schema(path);
    assert.equal(after.version, 12);
    assert.deepEqual(after.objects.filter(row => row.name !== 'reset_operation_receipts'), before.objects);
    assert.deepEqual(rows(path, financialTables), records);
    await reopen(path, async db => {
      assert.equal(await db.first('PRAGMA foreign_key_check', []), null);
      assert.equal(await db.first('SELECT 1 FROM reset_operation_receipts', []), null);
      assert.deepEqual((await db.all<{ origin: string }>("PRAGMA index_list('reset_operation_receipts')", [])).map(r => r.origin).sort(), ['pk', 'u']);
      assert.deepEqual(await db.all("PRAGMA foreign_key_list('reset_operation_receipts')", []), []);
      await assert.rejects(verifyPaymentRemindersV11Schema(db));
      const portable = await captureV11Snapshot(db);
      assert.equal(portable.schemaVersion, 11);
      assert.equal(portable.tables.some(table => table.name === 'reset_operation_receipts'), false);
    });
    const oldReader = createSharedV11ReminderOwner(async () => driver(path));
    try { await assert.rejects(oldReader.initialize(), { code: 'unsupported-schema' }); } finally { await oldReader.close(); }
    await assert.rejects(migrate(driver(path)), { code: 'unsupported-schema' });
    assert.equal(await classify(path), 'V12');
    assert.deepEqual(rows(path, financialTables), records);
  }));

for (const lane of ['account', 'bank']) test('Stage A preserves occupied ' + lane + ' recovery lane', () =>
  sqliteFixture(async path => {
    await seedSix(path);
    const owner = createSharedV11ReminderOwner(async () => driver(path));
    try {
      if (lane === 'account') await owner.stage(wallet('pending-wallet'));
      else await owner.bankLifecycle.stage({ kind: 'bank.rename', accountId: 'bank', expectedRevision: 0,
        operationKey: 'rename:bank', name: 'Renamed' });
    } finally { await owner.close(); }
    const before = rows(path, financialTables);
    await assert.rejects(migrate(driver(path)), { code: 'migration-pending' });
    assert.equal(await classify(path), 'V11');
    assert.deepEqual(rows(path, financialTables), before);
  }));

test('Stage A refuses invalid reminder evidence even with exact V11 DDL', () => sqliteFixture(async path => {
  await seedSix(path);
  await reopen(path, db => db.exec("UPDATE payment_reminder_preferences SET command_json='{}'"));
  assert.equal(await classify(path), 'V11');
  await assert.rejects(migrate(driver(path)));
  assert.equal(await classify(path), 'V11');
}));

for (const fault of ['before DDL', 'SQL error', 'after DDL', 'after version', 'target schema', 'row drift', 'before commit', 'lost response']) {
  test('Stage A interruption at ' + fault + ' resolves by independent reopen', () => sqliteFixture(async path => {
    await seedSix(path);
    const records = rows(path, financialTables), original = schema(path);
    const base = driver(path), log: string[] = [];
    let injected = false;
    const interrupt = () => { injected = true; throw Error('fixture interruption'); };
    const connection: SqliteDriver = { ...base, async exec(sql) {
      log.push(sql);
      if (sql === MAINTENANCE_RECEIPT_SQL) {
        if (fault === 'before DDL') interrupt();
        if (fault === 'SQL error') { injected = true; return base.exec(sql.replace(' STRICT;', ' INVALID;')); }
      }
      if (sql === 'COMMIT' && fault === 'before commit') interrupt();
      await base.exec(sql);
      if (sql === MAINTENANCE_RECEIPT_SQL && fault === 'after DDL') interrupt();
      if (sql === 'PRAGMA user_version = 12') {
        if (fault === 'after version') interrupt();
        if (fault === 'target schema') { injected = true; await base.exec('CREATE INDEX unexpected ON reset_operation_receipts(kind)'); }
        if (fault === 'row drift') { injected = true; await base.exec('UPDATE payment_reminder_preferences SET revision=revision+1'); }
      }
      if (sql === 'COMMIT' && fault === 'lost response') interrupt();
    } };
    await assert.rejects(migrate(connection), { code: fault === 'lost response' ? 'rollback' :
      fault === 'target schema' || fault === 'row drift' ? 'unsupported-schema' : 'transaction' });
    assert.ok(injected);
    assert.equal(log.filter(sql => sql === 'BEGIN IMMEDIATE').length, 1);
    assert.equal(log.filter(sql => sql === MAINTENANCE_RECEIPT_SQL).length, 1);
    assert.equal(log.at(-1), 'ROLLBACK');
    assert.equal(await classify(path), fault === 'lost response' ? 'V12' : 'V11');
    if (fault !== 'lost response') assert.deepEqual(schema(path), original);
    assert.deepEqual(rows(path, financialTables), records);
  }));
}

test('Stage A connection loss with uncommitted V12 reopens as exact V11 without retry', () => sqliteFixture(async path => {
  await seedSix(path);
  const before = rows(path, financialTables);
  const base = driver(path);
  let disconnected = false, attempts = 0;
  await assert.rejects(migrate({ ...base,
    async exec(sql) {
      if (sql === 'BEGIN IMMEDIATE') attempts++;
      await base.exec(sql);
      if (sql === 'PRAGMA user_version = 12') {
        await base.close();
        disconnected = true;
        throw Error('fixture connection lost');
      }
    },
    async close() { if (!disconnected) await base.close(); },
  }), { code: 'rollback' });
  assert.equal(disconnected, true);
  assert.equal(attempts, 1);
  assert.equal(await classify(path), 'V11');
  assert.deepEqual(rows(path, financialTables), before);
}));

test('Stage A refuses V10, incomplete, unsupported and altered source schemas without repair', () => sqliteFixture(async path => {
  await assert.rejects(migrate(driver(path)), { code: 'unsupported-schema' });
  assert.equal(schema(path).version, 10);
  await emptyV11(path);
  await reopen(path, async db => {
    await assert.rejects(verifyMaintenanceV12Schema(db));
    await db.exec('CREATE TABLE unexpected (value TEXT)');
  });
  const changed = schema(path);
  await assert.rejects(migrate(driver(path)), { code: 'unsupported-schema' });
  assert.deepEqual(schema(path), changed);
  await reopen(path, db => db.exec('DROP TABLE unexpected; PRAGMA user_version=13'));
  await assert.rejects(migrate(driver(path)), { code: 'unsupported-schema' });
  assert.equal(await classify(path), 'invalid');
}));

test('Stage A rejects partial V12 and noncanonical columns, constraints, indexes, triggers and financial definitions', async () => {
    const ddl = MAINTENANCE_RECEIPT_SQL;
    for (const change of [
      '', ddl.replace(' UNIQUE(databaseId,generation)', ' UNIQUE(databaseId,operationId)'),
      ddl.replace('PRIMARY KEY', ''), ddl.replace('version = 1', 'version >= 1'),
      ddl.replace('scope TEXT NOT NULL', 'scope TEXT'), ddl.replace('scope TEXT', 'scope BLOB'),
      ddl.replace(') STRICT;', ');'), ddl.replace('version INTEGER', 'extra TEXT, version INTEGER'),
      ddl + ' CREATE TABLE unexpected(x TEXT)', ddl + ' CREATE INDEX extra ON reset_operation_receipts(kind)',
      ddl + ' CREATE TRIGGER extra BEFORE INSERT ON accounts BEGIN SELECT 1; END',
      ddl + ' ALTER TABLE accounts ADD COLUMN extra TEXT',
      ddl + ' ALTER TABLE payment_reminder_preferences RENAME COLUMN revision TO other',
    ]) await sqliteFixture(async path => {
      await emptyV11(path);
      // Committed malformed fixture, inspected on a new connection, never auto-repaired.
      await reopen(path, db => db.exec('PRAGMA user_version = 12; ' + change));
      assert.equal(await classify(path), 'invalid', change);
      await assert.rejects(migrate(driver(path)), { code: 'unsupported-schema' });
      assert.equal(await classify(path), 'invalid');
    }, false);
});

test('Stage A rejects disabled checks and shadow tables on the supplied connection', () => sqliteFixture(async path => {
  await emptyV11(path);
  for (const sql of ['PRAGMA ignore_check_constraints=ON', 'CREATE TEMP TABLE accounts(x TEXT)']) {
    const db = driver(path);
    await db.exec(sql);
    await assert.rejects(migrate(db), { code: 'unsupported-schema' });
    assert.equal(await classify(path), 'V11');
  }
}));

test('Stage A SQLite enforces receipt identity, binding, format and retention on reopen', () => sqliteFixture(async path => {
  await emptyV11(path);
  await migrate(driver(path));
  const receipt = maintenanceReceipt(intent, identity);
  const columns = Object.keys(receipt) as (keyof MaintenanceReceipt)[];
  const sql = 'INSERT INTO reset_operation_receipts (' + columns.join(',') + ') VALUES (' + columns.map(() => '?').join(',') + ')';
  await reopen(path, async db => {
    const insert = (overrides: Record<string, string | number | null>) =>
      db.run(sql, columns.map(key => Object.hasOwn(overrides, key) ? overrides[key] : receipt[key]));
    for (const key of columns.filter(key => key !== 'artifactId')) await assert.rejects(insert({ [key]: null }), /NOT NULL/);
    for (const invalid of [
      { version: 2 }, { status: 'pending' }, { operationId: 'a'.repeat(31) }, { operationId: 'A'.repeat(32) },
      { operationId: intent.id + '\0x' }, { scope: '' }, { scope: 's'.repeat(1025) }, { kind: 'other' },
      { databaseId: '' }, { databaseId: 'bad/id' }, { databaseId: 'x'.repeat(129) },
      { generation: -1 }, { generation: 1.5 }, { generation: Number.MAX_SAFE_INTEGER + 1 },
      { createdAt: '2026-02-29T00:00:00.000Z' }, { createdAt: '2026-01-01T24:00:00.000Z' },
      { createdAt: 'x'.repeat(24) }, { sourceDigest: 'F'.repeat(64) }, { targetDigest: '0'.repeat(63) },
      { artifactId: 'z'.repeat(32) }, { kind: 'restore' },
    ] as Record<string, string | number | null>[]) await assert.rejects(insert(invalid), /CHECK constraint|cannot store/);
    await insert({});
    await assert.rejects(insert({}), /UNIQUE/);
    await assert.rejects(insert({ generation: 4, targetDigest: 'e'.repeat(64) }), /UNIQUE/);
    await assert.rejects(insert({ operationId: 'd'.repeat(32) }), /UNIQUE/);
    await insert({ operationId: 'e'.repeat(32), generation: 4, kind: 'reset-app' });
    await insert({ operationId: 'f'.repeat(32), generation: 5, kind: 'restore', artifactId: '9'.repeat(32) });
  });
  await reopen(path, async db => {
    await verifyMaintenanceV12Schema(db);
    const stored = await db.all<MaintenanceReceipt>('SELECT * FROM reset_operation_receipts ORDER BY generation', []);
    assert.equal(stored.length, 3);
    for (const row of stored) validateMaintenanceReceipt(row);
    assert.deepEqual({ ...stored[0] }, receipt);
  });
}));
