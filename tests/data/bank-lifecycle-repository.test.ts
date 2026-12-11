import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createIsolatedBankLifecycleRepository } from '../../src/data/accounts/bank-lifecycle-repository';
import { createSharedAccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createGuardedBankLifecycleRepositoryDatabase, createGuardedSharedAccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

type Faults = { beforeRun?: (sql: string) => void; afterExec?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { faults.beforeRun?.(sql); return { changes: Number(db.prepare(sql).run(...params).changes) }; },
    close: async () => { db.close(); } };
}
const bank = (id: string, minor = false): BankCreateCommand => ({
  kind: 'bank', accountId: id, name: 'Synthetic Bank', currency: 'INR', openingAmount: minor ? '-12.34' : '0.00',
  operationKey: 'create:' + id, effectiveDate: '2026-12-08',
  opening: minor ? { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' } : null,
  paymentModes: [{ id: id + ':upi', name: 'Daily', kind: 'upi' }, { id: id + ':cheque', name: 'Cheque', kind: 'cheque' }],
});
const cash: CashCreateCommand = { kind: 'cash', accountId: 'cash', name: 'Synthetic Cash', currency: 'INR',
  openingAmount: '0.00', operationKey: 'create:cash', effectiveDate: '2026-12-08', opening: null };
const intent = (key: string, revision: number, accountId = 'bank') => ({ accountId, operationKey: key, expectedRevision: revision });
const rename = (key = 'rename', revision = 0, accountId = 'bank', name = 'Renamed') => ({ ...intent(key, revision, accountId), kind: 'bank.rename', name });
const archive = (key = 'archive', revision = 0, accountId = 'bank') => ({ ...intent(key, revision, accountId), kind: 'bank.archive' });
const add = (key = 'add', revision = 0, accountId = 'bank', id = 'new-mode') => ({ ...intent(key, revision, accountId),
  kind: 'bank.mode.add', mode: { id, name: 'Card', kind: 'debitCard' } });
const edit = (key = 'edit', revision = 0) => ({ ...intent(key, revision), kind: 'bank.mode.edit', mode: { id: 'bank:upi', name: 'Updated', kind: 'debitCard' } });
const remove = (key = 'delete', revision = 0) => ({ ...intent(key, revision), kind: 'bank.mode.delete', modeId: 'bank:upi' });

type Database = ReturnType<typeof createGuardedBankLifecycleRepositoryDatabase>;
type Repository = ReturnType<typeof createIsolatedBankLifecycleRepository>;
const open = (path: string, faults: Faults = {}) => createGuardedBankLifecycleRepositoryDatabase(async () => driver(path, faults));
const tables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'bank_create_evidence', 'bank_payment_modes',
  'bank_lifecycle_operations', 'bank_mode_identities', 'pending_account_create'];
const rows = (db: Database) => db.write(s => Promise.all(tables.map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-bank-lifecycle-'));
  const path = join(dir, 'synthetic.db');
  try {
    const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
    try {
      const journal = createSharedAccountJournal(v3);
      for (const command of [bank('bank'), bank('other', true), cash]) {
        await journal.stage(command); await journal.commit(command); await journal.list(); await journal.acknowledge(command);
      }
    } finally { await v3.close(); }
    await work(path);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function committed(repo: Repository, command: unknown) {
  const result = await repo.manage(command);
  assert.equal(result.status, 'committed');
  if (result.status !== 'committed') throw new Error('Expected committed receipt');
  return result;
}
const errorCode = (code: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === code;

test('isolated Bank lifecycle persists all five commands, ordered modes and no-op receipts across restart', async () => fixture(async path => {
  const db = open(path); const repo = createIsolatedBankLifecycleRepository(db);
  try {
    const before = await rows(db);
    const first = await committed(repo, rename());
    assert.equal(first.receipt.snapshot.revision, 1);
    const same = await committed(repo, rename('same', 1));
    assert.equal(same.receipt.outcome, 'unchanged'); assert.equal(same.receipt.snapshot.revision, 1); assert.equal(same.receipt.sequence, 2);
    await committed(repo, add('add', 1));
    await committed(repo, edit('edit', 2));
    const deleted = await committed(repo, remove('delete', 3));
    assert.deepEqual(deleted.receipt.snapshot.paymentModes.map(mode => mode.id), ['bank:cheque', 'new-mode']);
    const archived = await committed(repo, archive('archive', 4));
    assert.equal(archived.receipt.snapshot.account.status, 'archived');
    assert.equal(archived.receipt.snapshot.revision, 5);
    assert.equal(archived.receipt.snapshot.balance.minorUnits, 0);
    const after = await rows(db);
    for (const index of [1, 2, 3, 4, 8]) assert.deepEqual(after[index], before[index]);
    assert.equal(after[6].length, 6); assert.equal(after[7].length, 5);
    const list = await repo.list();
    await db.close();
    assert.deepEqual(await repo.list(), list);
    const replayed = await committed(repo, rename());
    assert.equal(replayed.replayed, true); assert.deepEqual(replayed.receipt, first.receipt);
    assert.deepEqual(await repo.inspect(rename()), replayed);
    assert.deepEqual(await rows(db), after);
    assert.equal((await repo.manage(rename('new', 5))).status, 'archived');
  } finally { await db.close(); }
}));

test('stale revisions, signed balance archive, collisions, missing modes and reused deleted mode IDs never write', async () => fixture(async path => {
  const db = open(path); const repo = createIsolatedBankLifecycleRepository(db);
  try {
    await committed(repo, remove());
    const before = await rows(db);
    const blocked: readonly [unknown, string][] = [
      [rename('stale'), 'stale'], [archive('negative', 0, 'other'), 'nonzero-balance'],
      [rename('create:cash', 1), 'key-conflict'], [rename('opening:other', 1), 'key-conflict'],
      [rename('delete', 1), 'key-conflict'], [rename('missing', 0, 'cash'), 'not-found'],
      [add('reuse', 1, 'bank', 'bank:upi'), 'duplicate-mode'],
      [add('cross-reuse', 0, 'other', 'bank:upi'), 'duplicate-mode'],
      [remove('missing-mode', 1), 'mode-not-found'],
      [{ ...add('limit', 1), mode: { id: 'limit', name: 'More', kind: 'cheque' } }, 'mode-limit'],
      [rename('raw-limit', 1, 'bank', ' '.repeat(31) + 'Name'), 'invalid-command'],
    ];
    for (const [command, status] of blocked) assert.equal((await repo.manage(command)).status, status);
    assert.deepEqual(await repo.inspect(rename('absent', 1)), { status: 'not-recorded' });
    assert.deepEqual(await repo.inspect(rename('delete', 1)), { status: 'key-conflict' });
    assert.deepEqual(await rows(db), before);
  } finally { await db.close(); }
}));

test('serialized duplicate and concurrent stale commands create one durable receipt', async () => fixture(async path => {
  const db = open(path); const repo = createIsolatedBankLifecycleRepository(db);
  try {
    const results = await Promise.all([repo.manage(rename()), repo.manage(rename()), repo.manage(rename('competing'))]);
    assert.deepEqual(results.map(result => result.status), ['committed', 'committed', 'stale']);
    if (results[0].status !== 'committed' || results[1].status !== 'committed') throw new Error('Expected receipt');
    assert.equal(results[0].replayed, false); assert.equal(results[1].replayed, true);
    assert.deepEqual(results[0].receipt, results[1].receipt);
    assert.equal((await rows(db))[6].length, 1);
  } finally { await db.close(); }
}));

const failures = [
  ['UPDATE accounts SET name=', rename()], ["UPDATE accounts SET status=", archive()],
  ['INSERT INTO bank_payment_modes', add()], ['UPDATE bank_payment_modes SET kind=', edit()],
  ['DELETE FROM bank_payment_modes', remove()], ['UPDATE bank_payment_modes SET position=', remove()],
  ['INSERT INTO bank_lifecycle_operations', add()],
] as const;
for (const [prefix, command] of failures) {
  test('failure at ' + prefix + ' rolls back metadata, identities and receipt', async () => fixture(async path => {
    let fail = false; let injected = 0;
    const db = open(path, { beforeRun(sql) { if (fail && sql.startsWith(prefix)) { injected++; throw new Error('Synthetic SQL failure'); } } });
    const repo = createIsolatedBankLifecycleRepository(db);
    try {
      const before = await rows(db);
      fail = true; await assert.rejects(repo.manage(command), errorCode('statement')); fail = false;
      assert.equal(injected, 1); assert.deepEqual(await rows(db), before);
      assert.deepEqual(await repo.inspect(command), { status: 'not-recorded' });
      await committed(repo, command);
    } finally { await db.close(); }
  }));
}

test('lost commit response requires explicit inspection with the same command after reopening', async () => fixture(async path => {
  let lose = false;
  const db = open(path, { afterExec(sql) { if (lose && sql === 'COMMIT') { lose = false; throw new Error('Synthetic lost commit response'); } } });
  const repo = createIsolatedBankLifecycleRepository(db);
  const reopened = open(path); const recovered = createIsolatedBankLifecycleRepository(reopened);
  try {
    await repo.list(); lose = true;
    await assert.rejects(repo.manage(add()), errorCode('rollback'));
    await assert.rejects(repo.list(), errorCode('unusable'));
    await db.close();
    const inspection = await recovered.inspect(add());
    assert.equal(inspection.status, 'committed');
    if (inspection.status !== 'committed') throw new Error('Expected durable receipt');
    assert.equal(inspection.receipt.snapshot.revision, 1);
    assert.equal((await committed(recovered, add())).replayed, true);
    assert.equal((await rows(reopened))[6].length, 1);
    assert.equal((await rows(reopened))[7].length, 5);
  } finally { await db.close(); await reopened.close(); }
}));

test('unrecorded metadata mutation or forged receipt fails closed on a subsequent verified read', async () => fixture(async path => {
  const db = open(path); const repo = createIsolatedBankLifecycleRepository(db);
  try {
    await repo.list();
    await db.write(s => s.run("UPDATE bank_payment_modes SET nickname='Tampered' WHERE mode_id='bank:upi'", []));
    await assert.rejects(repo.list());
    await db.write(s => s.run("UPDATE bank_payment_modes SET nickname='Daily' WHERE mode_id='bank:upi'", []));
    await db.write(s => s.run("INSERT INTO bank_lifecycle_operations VALUES ('forged','bank','bank',1,1,'bank.rename','{}',0,1,'updated')", []));
    await assert.rejects(repo.list());
    await db.close(); await assert.rejects(db.initialize());
  } finally { await db.close(); }
}));

test('isolated repository blocks V4 with occupied create slot rather than auto recovering', async () => fixture(async path => {
  const db = open(path); const repo = createIsolatedBankLifecycleRepository(db);
  try {
    await repo.list();
    await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,2,'cash','pending','{}',1,'{}','prepared',NULL)", []));
    await assert.rejects(repo.manage(rename()));
    assert.equal((await rows(db))[6].length, 0);
    await db.close(); await assert.rejects(db.initialize());
  } finally { await db.close(); }
}));
