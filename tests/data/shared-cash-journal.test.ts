import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createCashJournal, createSharedCashJournal } from '../../src/data/accounts/cash-journal';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { createGuardedAccountUpgradeDatabase } from '../../src/data/sqlite/account-upgrade';
import { ACCOUNT_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/account-journal-migrations';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const memory = () => createGuardedAccountUpgradeDatabase(async () => driver(':memory:'));
const legacyMemory = () => createSqliteDatabase(async () => driver(':memory:'), CASH_JOURNAL_MIGRATIONS);
const cash = (id: string, zero = false): CashCreateCommand => ({ kind: 'cash', name: 'Synthetic Cash', currency: 'INR', openingAmount: zero ? '0.00' : '12.50',
  effectiveDate: '2026-12-08', operationKey: 'create:' + id, accountId: id, opening: zero ? null : { eventId: 'event:' + id,
    entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' } });
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-shared-cash-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const financialRows = (db: Database) => db.read(async s => Promise.all(['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations'].map(table =>
  s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
const slot = (db: Database, shared = true) => db.read(s => s.all(
  'SELECT operation_key,command_json,payload_version,canonical_payload,phase,result_account_id FROM ' +
  (shared ? 'pending_account_create' : 'pending_cash_create'), []));
const rename = (id: string) => ({ kind: 'cash.rename' as const, accountId: id, expectedName: 'Synthetic Cash', name: 'Renamed' });
const archive = (id: string) => ({ kind: 'cash.archive' as const, accountId: id, expectedName: 'Synthetic Cash' });
async function save(journal: ReturnType<typeof createSharedCashJournal>, cmd: CashCreateCommand) {
  await journal.stage(cmd); await journal.commit(cmd); await journal.acknowledge(cmd);
}

test('V3 Cash and V2 Cash retain exact canonical snapshots, receipts, ledger and lifecycle results', async () => {
  const v2 = legacyMemory(); const v3 = memory();
  const legacy = createCashJournal(v2); const shared = createSharedCashJournal(v3);
  try {
    for (const cmd of [cash('positive'), cash('zero', true)]) {
      assert.deepEqual(await shared.stage(cmd), await legacy.stage(cmd));
      assert.deepEqual(await slot(v3), await slot(v2, false));
      assert.deepEqual(await shared.commit(cmd), await legacy.commit(cmd));
      assert.deepEqual(await shared.commit(cmd), await legacy.commit(cmd));
      assert.deepEqual(await slot(v3), await slot(v2, false));
      assert.deepEqual(await financialRows(v3), await financialRows(v2));
      await shared.acknowledge(cmd); await legacy.acknowledge(cmd);
    }
    assert.deepEqual(await shared.manage(rename('positive')), await legacy.manage(rename('positive')));
    assert.deepEqual(await shared.manage(archive('zero')), await legacy.manage(archive('zero')));
    assert.deepEqual(await financialRows(v3), await financialRows(v2));
    assert.deepEqual(await createCashRepository(v3).list(), await createCashRepository(v2).list());
    assert.deepEqual(await shared.inspect(), { status: 'empty' });
    await assert.rejects(shared.stage(cash('positive')));
  } finally { await v2.close(); await v3.close(); }
});

test('upgraded V2 Cash data remains visible and V3 admits a distinct new Cash create', async () => fixture(async path => {
  const v2 = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const v3 = createGuardedAccountUpgradeDatabase(async () => driver(path));
  try {
    await save(createCashJournal(v2), cash('old'));
    const before = await financialRows(v2); await v2.close();
    const shared = createSharedCashJournal(v3);
    assert.deepEqual(await shared.inspect(), { status: 'empty' });
    assert.deepEqual(await financialRows(v3), before);
    await assert.rejects(shared.stage(cash('old')));
    await save(shared, cash('new', true));
    assert.deepEqual((await createCashRepository(v3).list()).map(row => [row.account.id, row.balance.minorUnits]), [['new', 0], ['old', 1250]]);
    await v3.close(); await assert.rejects(v2.initialize());
  } finally { await v2.close(); await v3.close(); }
}));

test('V3 prepared and committed slots survive reopen; no posting on inspect and no duplicate commit', async () => fixture(async path => {
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path)); const cmd = cash('pending');
  const journal = createSharedCashJournal(db);
  try {
    await save(journal, cash('existing', true));
    const before = await financialRows(db);
    const prepared = await journal.stage(cmd); const preparedRow = await slot(db);
    await db.close();
    assert.deepEqual(await journal.inspect(), prepared); assert.deepEqual(await slot(db), preparedRow);
    assert.deepEqual(await financialRows(db), before);
    await assert.rejects(journal.stage(cash('other')));
    await assert.rejects(journal.manage(rename('existing')));
    await assert.rejects(journal.manage(archive('existing')));
    await assert.rejects(journal.acknowledge(cmd));
    await assert.rejects(journal.commit({ ...cmd, name: 'Changed' }));
    const committed = await journal.commit(cmd); const committedRow = await slot(db);
    const after = await financialRows(db); await db.close();
    assert.deepEqual(await journal.inspect(), committed);
    assert.deepEqual(await journal.commit(cmd), committed);
    assert.deepEqual(await slot(db), committedRow);
    assert.deepEqual(await financialRows(db), after);
    await assert.rejects(journal.stage(cash('other')));
    await assert.rejects(journal.manage(rename('existing')));
    await assert.rejects(journal.cancel(cmd));
    await journal.acknowledge(cmd);
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.deepEqual(await financialRows(db), after);
    await db.close();
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.deepEqual(await financialRows(db), after);
  } finally { await db.close(); }
}));

test('V3 explicit cancel removes only the exact prepared slot and never financial records', async () => {
  const db = memory(); const journal = createSharedCashJournal(db); const cmd = cash('cancel');
  try {
    const before = await financialRows(db);
    const prepared = await journal.stage(cmd);
    assert.deepEqual(await journal.stage({ ...cmd, openingAmount: '012.5' }), prepared);
    await assert.rejects(journal.cancel({ ...cmd, accountId: 'wrong' }));
    assert.deepEqual(await journal.inspect(), prepared);
    await journal.cancel(cmd);
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.deepEqual(await financialRows(db), before);
    await assert.rejects(journal.commit(cmd));
    await save(journal, cash('next'));
  } finally { await db.close(); }
});

test('V3 concurrent stage attempts share one serialized slot; only one command can enter', async () => {
  const db = memory(); const journal = createSharedCashJournal(db);
  try {
    const first = cash('first'); const second = cash('second');
    const results = await Promise.allSettled([journal.stage(first), journal.stage(second)]);
    assert.equal(results.filter(item => item.status === 'fulfilled').length, 1);
    assert.deepEqual(await journal.inspect(), { status: 'prepared', command: first });
    assert.deepEqual(await financialRows(db), [[], [], [], []]);
    await journal.cancel(first);
  } finally { await db.close(); }
});

test('failed V3 committed marker rolls back account, opening and receipt; explicit retry succeeds', async () => {
  let fail = true;
  const db = createGuardedAccountUpgradeDatabase(async () => {
    const base = driver(':memory:');
    return { ...base, run: async (sql, params) => {
      if (fail && sql.startsWith('UPDATE pending_account_create SET phase=')) { fail = false; throw new Error('Synthetic interruption'); }
      return base.run(sql, params);
    } };
  });
  const journal = createSharedCashJournal(db); const cmd = cash('rollback');
  try {
    const prepared = await journal.stage(cmd); const before = await slot(db);
    await assert.rejects(journal.commit(cmd));
    assert.deepEqual(await financialRows(db), [[], [], [], []]);
    assert.deepEqual(await journal.inspect(), prepared); assert.deepEqual(await slot(db), before);
    assert.equal((await journal.commit(cmd)).status, 'committed');
    await journal.acknowledge(cmd);
    assert.equal((await createCashRepository(db).list())[0].balance.minorUnits, 1250);
  } finally { await db.close(); }
});

test('V2 and V3 public journal adapters cannot accidentally write the wrong schema', async () => {
  const v2 = legacyMemory(); const v3 = memory();
  try {
    await assert.rejects(createSharedCashJournal(v2).stage(cash('wrong-v2')));
    await assert.rejects(createCashJournal(v3).stage(cash('wrong-v3')));
    await assert.rejects(createCashRepository(v3).create(cash('legacy')));
    assert.deepEqual(await createCashJournal(v2).inspect(), { status: 'empty' });
    assert.deepEqual(await createSharedCashJournal(v3).inspect(), { status: 'empty' });
    assert.deepEqual(await financialRows(v3), [[], [], [], []]);
  } finally { await v2.close(); await v3.close(); }
});

test('V3 Cash-only compatibility refuses a Bank slot and preserves it on failed reopen', async () => fixture(async path => {
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
  const raw = createSqliteDatabase(async () => driver(path), ACCOUNT_JOURNAL_MIGRATIONS);
  const journal = createSharedCashJournal(db);
  try {
    await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,2,'bank','bank-key','{}',2,'{}','prepared',NULL)", []));
    const before = await slot(db);
    await assert.rejects(journal.inspect()); await assert.rejects(journal.stage(cash('blocked')));
    await assert.rejects(journal.manage(rename('blocked')));
    await db.close(); await assert.rejects(db.initialize());
    assert.deepEqual(await slot(raw), before);
    assert.deepEqual(await financialRows(raw), [[], [], [], []]);
  } finally { await db.close(); await raw.close(); }
}));

test('V3 corrupt committed Cash snapshot rejects recovery and preserves original rows on reopen', async () => fixture(async path => {
  const db = createGuardedAccountUpgradeDatabase(async () => driver(path));
  const raw = createSqliteDatabase(async () => driver(path), ACCOUNT_JOURNAL_MIGRATIONS);
  const journal = createSharedCashJournal(db); const cmd = cash('corrupt');
  try {
    await journal.stage(cmd); await journal.commit(cmd);
    await db.write(s => s.run("UPDATE pending_account_create SET canonical_payload='{}'", []));
    const before = await financialRows(db); const row = await slot(db);
    await assert.rejects(journal.inspect()); await assert.rejects(journal.acknowledge(cmd));
    await db.close(); await assert.rejects(db.initialize());
    assert.deepEqual(await financialRows(raw), before); assert.deepEqual(await slot(raw), row);
  } finally { await db.close(); await raw.close(); }
}));

test('V3 rejects unsupported Bank account history even when the shared slot is empty', async () => {
  const db = memory(); const journal = createSharedCashJournal(db);
  try {
    await db.write(s => s.run("INSERT INTO accounts VALUES ('unsupported','Synthetic','bank','INR','active')", []));
    await assert.rejects(journal.inspect()); await assert.rejects(journal.stage(cash('blocked')));
    await assert.rejects(journal.manage(rename('blocked')));
    assert.deepEqual(await slot(db), []);
    assert.equal((await db.read(s => s.all('SELECT id FROM accounts', []))).length, 1);
  } finally { await db.close(); }
});
