import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { readSharedV5AccountHistory } from '../../src/data/accounts/shared-account-history';
import { createGuardedSharedV4AccountDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { BANK_LIFECYCLE_MIGRATIONS } from '../../src/data/sqlite/bank-lifecycle-migrations';
import { BANK_LIFECYCLE_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/bank-lifecycle-journal-migrations';
import { SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import type { SharedAccountRepository } from '../../src/features/accounts/application/shared-account-repository';

const bank = (id = 'bank'): BankCreateCommand => ({ kind: 'bank', accountId: id, name: 'Synthetic Bank', currency: 'INR',
  openingAmount: '0.00', operationKey: 'create:' + id, effectiveDate: '2026-12-08', opening: null,
  paymentModes: [{ id: id + ':upi', name: 'Daily', kind: 'upi' }] });
const rename: BankLifecycleCommand = { kind: 'bank.rename', accountId: 'bank', operationKey: 'rename', expectedRevision: 0, name: 'Renamed' };
const add: BankLifecycleCommand = { kind: 'bank.mode.add', accountId: 'bank', operationKey: 'add', expectedRevision: 0,
  mode: { id: 'mode-new', name: 'Card', kind: 'debitCard' } };
type Faults = { beforeRun?: (sql: string) => void; afterExec?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { faults.beforeRun?.(sql); return { changes: Number(db.prepare(sql).run(...params).changes) }; },
    close: async () => { db.close(); } };
}
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-bank-v5-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const open = (path: string, faults: Faults = {}) => createGuardedSharedV5AccountDatabase(async () => driver(path, faults));
type Database = ReturnType<typeof open>;
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_create_evidence',
  'bank_payment_modes','bank_lifecycle_operations','bank_mode_identities','pending_account_create','pending_bank_lifecycle'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
async function save(journal: SharedAccountRepository, command = bank()) {
  await journal.stage(command); await journal.commit(command); await journal.list(); await journal.acknowledge(command);
}
const errorCode = (code: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === code;

test('V5 migration preserves V4 records, defers occupied V4 create slot and retains earlier migrations', async () => fixture(async path => {
  const v4 = createGuardedSharedV4AccountDatabase(async () => driver(path));
  const v5 = open(path); const old = createSharedV4AccountJournal(v4);
  try {
    assert.deepEqual(BANK_LIFECYCLE_JOURNAL_MIGRATIONS.slice(0,4), BANK_LIFECYCLE_MIGRATIONS);
    await save(old); const prior = await old.list();
    await old.stage(bank('pending')); await v4.close();
    await assert.rejects(v5.initialize(), errorCode('migration-pending'));
    assert.equal((await old.inspect()).status, 'prepared');
    await old.cancel(bank('pending')); await v4.close();
    assert.deepEqual(await createSharedV5AccountJournal(v5).list(), prior);
    assert.deepEqual(await createBankLifecycleJournal(v5).inspect(), { status: 'empty' });
    await v5.close(); await assert.rejects(v4.initialize(), errorCode('unsupported-schema'));
  } finally { await v4.close(); await v5.close(); }
}));

for (const phase of ['prepared','committed'] as const) {
  test('V5 ' + phase + ' intent survives restart and blocks other writes until explicit resolution', async () => fixture(async path => {
    const db = open(path), creates = createSharedV5AccountJournal(db), lifecycle = createBankLifecycleJournal(db);
    try {
      await save(creates);
      assert.equal((await lifecycle.stage(rename)).status, 'prepared');
      assert.equal((await creates.list())[0].account.name, 'Synthetic Bank');
      if (phase === 'committed') await lifecycle.commit(rename);
      const before = await rows(db), state = await lifecycle.inspect();
      await db.close();
      assert.deepEqual(await lifecycle.inspect(), state);
      assert.deepEqual(await rows(db), before);
      await assert.rejects(creates.stage(bank('other')));
      await assert.rejects(creates.manageCash({ kind: 'cash.rename', accountId: 'missing', expectedName: 'Old', name: 'New' }));
      await assert.rejects(readSharedV5AccountHistory(db, 'bank'));
      await assert.rejects(lifecycle.stage(add));
      if (phase === 'prepared') {
        await assert.rejects(lifecycle.acknowledge(rename)); await lifecycle.cancel(rename);
        assert.equal((await creates.list())[0].account.name, 'Synthetic Bank');
      } else {
        await assert.rejects(lifecycle.cancel(rename));
        assert.deepEqual(await lifecycle.commit(rename), state);
        await creates.list(); await lifecycle.acknowledge(rename);
        assert.equal((await readSharedV5AccountHistory(db, 'bank'))?.account.name, 'Renamed');
        assert.deepEqual(await lifecycle.stage(rename), { status: 'replayed' });
      }
      assert.deepEqual(await lifecycle.inspect(), { status: 'empty' });
      await save(creates, bank('other'));
    } finally { await db.close(); }
  }));
}

test('V5 create slot excludes lifecycle and blocked admission never writes an intent', async () => fixture(async path => {
  const db = open(path), creates = createSharedV5AccountJournal(db), lifecycle = createBankLifecycleJournal(db);
  try {
    await save(creates);
    await creates.stage(bank('pending'));
    await assert.rejects(lifecycle.stage(rename));
    await creates.cancel(bank('pending'));
    const before = await rows(db);
    assert.deepEqual(await lifecycle.stage({ ...rename, expectedRevision: 1 }), { status: 'blocked', reason: 'stale' });
    assert.deepEqual(await lifecycle.stage({ ...rename, operationKey: 'create:bank' }), { status: 'blocked', reason: 'key-conflict' });
    assert.deepEqual(await rows(db), before);
  } finally { await db.close(); }
}));

test('V5 failure before committed marker rolls back metadata, mode identity and receipt, retaining prepared intent', async () => fixture(async path => {
  let fail = false;
  const db = open(path, { beforeRun(sql) { if (fail && sql.startsWith('UPDATE pending_bank_lifecycle SET phase=')) throw new Error('Synthetic marker failure'); } });
  const creates = createSharedV5AccountJournal(db), lifecycle = createBankLifecycleJournal(db);
  try {
    await save(creates); await lifecycle.stage(add);
    const before = await rows(db);
    fail = true; await assert.rejects(lifecycle.commit(add), errorCode('statement')); fail = false;
    assert.deepEqual(await rows(db), before);
    await db.close(); assert.equal((await lifecycle.inspect()).status, 'prepared');
    assert.equal((await lifecycle.commit(add)).status, 'committed');
    await creates.list(); await lifecycle.acknowledge(add);
    assert.equal((await rows(db))[6].length, 1);
    assert.equal((await rows(db))[7].length, 2);
  } finally { await db.close(); }
}));

test('lost V5 commit response recovers exact committed intent after exclusive reopen, without reposting', async () => fixture(async path => {
  let lose = false;
  const db = open(path, { afterExec(sql) { if (lose && sql === 'COMMIT') { lose = false; throw new Error('Synthetic lost response'); } } });
  const creates = createSharedV5AccountJournal(db), lifecycle = createBankLifecycleJournal(db);
  const reopened = open(path);
  try {
    await save(creates); await lifecycle.stage(rename); lose = true;
    await assert.rejects(lifecycle.commit(rename), errorCode('rollback'));
    await assert.rejects(lifecycle.inspect(), errorCode('unusable'));
    await db.close();
    const recovered = createBankLifecycleJournal(reopened);
    const state = await recovered.inspect();
    assert.equal(state.status, 'committed');
    assert.deepEqual(await recovered.commit(rename), state);
    await createSharedV5AccountJournal(reopened).list(); await recovered.acknowledge(rename);
    assert.equal((await rows(reopened))[6].length, 1);
  } finally { await db.close(); await reopened.close(); }
}));

test('V5 SQL guards reject replacement, mutation and receipt insertion without exact prepared intent', async () => fixture(async path => {
  const db = open(path), creates = createSharedV5AccountJournal(db), lifecycle = createBankLifecycleJournal(db);
  try {
    await save(creates);
    const forged = "INSERT INTO bank_lifecycle_operations VALUES ('forged','bank','bank',1,1,'bank.rename','{}',0,1,'updated')";
    await assert.rejects(db.write(s => s.run(forged, [])));
    await lifecycle.stage(rename);
    for (const sql of ["UPDATE pending_bank_lifecycle SET command_json='{}'", "UPDATE pending_bank_lifecycle SET phase='committed',result_operation_key='rename'",
      "INSERT OR REPLACE INTO pending_bank_lifecycle SELECT * FROM pending_bank_lifecycle", forged]) {
      await assert.rejects(db.write(s => s.run(sql, [])));
    }
    await lifecycle.cancel(rename);
    assert.equal((await rows(db))[6].length, 0);
  } finally { await db.close(); }
}));
