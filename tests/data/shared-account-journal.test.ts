import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSharedAccountJournal, type SharedCreateCommand } from '../../src/data/accounts/shared-account-journal';
import { createCashJournal, createSharedCashJournal } from '../../src/data/accounts/cash-journal';
import { createGuardedSharedAccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { captureNewBankCreate } from '../../src/domain/accounts/bank/create-codec';
import { BANK_MODE_TYPES } from '../../src/domain/accounts/bank/payment-modes';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

function driver(path: string, shouldFail: (sql: string) => boolean = () => false): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => {
      if (shouldFail(sql)) throw new Error('Injected fixture failure');
      return { changes: Number(db.prepare(sql).run(...params).changes) };
    }, close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
type Journal = ReturnType<typeof createSharedAccountJournal>;
const opening = (id: string) => ({ eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' });
const bank = (id: string, openingAmount = '-12.34', currency: BankCreateCommand['currency'] = 'INR'): BankCreateCommand => ({
  kind: 'bank', name: 'Synthetic Bank', currency, openingAmount, effectiveDate: '2026-12-08', operationKey: 'create:' + id,
  accountId: id, opening: openingAmount === '0.00' ? null : opening(id),
  paymentModes: BANK_MODE_TYPES.flatMap(({ kind, limit }) => Array.from({ length: limit }, (_, index) => ({ id: id + ':' + kind + ':' + index, name: 'Synthetic Mode', kind }))),
});
const cash = (id: string): CashCreateCommand => ({ kind: 'cash', name: 'Synthetic Cash', currency: 'INR', openingAmount: '12.50',
  effectiveDate: '2026-12-08', operationKey: 'create:' + id, accountId: id, opening: opening(id) });
const memory = (fail?: (sql: string) => boolean) => createGuardedSharedAccountDatabase(async () => driver(':memory:', fail));
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence','pending_account_create'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
const counts = async (db: Database) => (await rows(db)).map(items => items.length);
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-shared-account-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
async function save(journal: Journal, command: SharedCreateCommand) {
  assert.equal((await journal.stage(command)).status, 'prepared');
  const result = await journal.commit(command);
  assert.equal(result.status, 'committed');
  assert.ok((await journal.list()).some(row => row.account.id === command.accountId));
  await journal.acknowledge(command);
}

test('one isolated mixed V3 journal saves Cash and signed/zero Bank with ordered modes and immutable evidence', async () => {
  const db = memory(); const journal = createSharedAccountJournal(db);
  try {
    await save(journal, cash('cash'));
    for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
      for (const amount of ['12.34', '-12.34', '0.00']) await save(journal, bank(currency + amount, amount, currency));
    }
    const list = await journal.list();
    assert.equal(list.length, 13);
    for (const row of list.filter(row => row.account.type === 'bank')) {
      const input = bank(row.account.id, row.account.id.slice(3), row.account.currency);
      const expected = captureNewBankCreate(input);
      assert.deepEqual(row.balance, expected.plan.amount);
      assert.deepEqual(row.paymentModes, expected.command.paymentModes);
    }
    assert.deepEqual(await counts(db), [13,9,9,13,96,12,0]);
    assert.equal((await journal.manageCash({ kind: 'cash.rename', accountId: 'cash', expectedName: 'Synthetic Cash', name: 'Renamed' })).status, 'updated');
    assert.equal((await journal.list()).find(row => row.account.id === 'cash')?.account.name, 'Renamed');
    await assert.rejects(createSharedCashJournal(db).inspect());
  } finally { await db.close(); }
});

test('Bank prepared and committed snapshots survive reopen; explicit commit, list and acknowledgment only', async () => fixture(async path => {
  const input = bank('b'); const db = createGuardedSharedAccountDatabase(async () => driver(path));
  try {
    const journal = createSharedAccountJournal(db);
    const prepared = await journal.stage(input);
    assert.deepEqual(await counts(db), [0,0,0,0,0,0,1]); await db.close();
    assert.deepEqual(await journal.inspect(), prepared);
    assert.deepEqual(await counts(db), [0,0,0,0,0,0,1]);
    const committed = await journal.commit(input);
    assert.deepEqual(await journal.commit(input), committed); await db.close();
    assert.deepEqual(await journal.inspect(), committed);
    assert.deepEqual(await counts(db), [1,1,1,1,8,1,1]);
    assert.equal((await journal.list())[0].balance.minorUnits, -1234);
    await assert.rejects(journal.cancel(input));
    await journal.acknowledge(input); await db.close();
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.deepEqual(await counts(db), [1,1,1,1,8,1,0]);
  } finally { await db.close(); }
}));

test('Bank acknowledged replay returns the original result without replacing caller identities or changed payload', async () => {
  const db = memory(); const journal = createSharedAccountJournal(db); const input = bank('original');
  const other = { ...bank('replacement'), operationKey: input.operationKey };
  try {
    await journal.stage(input);
    await assert.rejects(journal.stage(other)); await assert.rejects(journal.commit(other));
    await journal.commit(input); await journal.acknowledge(input);
    const before = await rows(db);
    assert.deepEqual(await journal.stage(other), { status: 'replayed', accountId: input.accountId });
    for (const altered of [{ ...other, name: 'Changed' }, { ...other, openingAmount: '2.00' },
      { ...other, paymentModes: [...other.paymentModes].reverse() }]) await assert.rejects(journal.stage(altered));
    await assert.rejects(journal.stage({ ...cash('other'), operationKey: input.operationKey }));
    assert.deepEqual(await rows(db), before);
  } finally { await db.close(); }
});

test('cross-group concurrent stage admits one slot; pending blocks Cash management and wrong actions', async () => {
  const db = memory(); const journal = createSharedAccountJournal(db);
  const cashInput = cash('next-cash'); const bankInput = bank('next-bank');
  try {
    await save(journal, cash('old'));
    const result = await Promise.allSettled([journal.stage(bankInput), journal.stage(cashInput)]);
    assert.equal(result.filter(item => item.status === 'fulfilled').length, 1);
    const state = await journal.inspect();
    assert.equal(state.status, 'prepared');
    if (state.status !== 'prepared') throw new Error('Expected prepared fixture');
    const wrong = state.command.kind === 'cash' ? bankInput : cashInput;
    await assert.rejects(journal.cancel(wrong));
    await assert.rejects(journal.acknowledge(state.command));
    await assert.rejects(journal.manageCash({ kind: 'cash.rename', accountId: 'old', expectedName: 'Synthetic Cash', name: 'Changed' }));
    await journal.cancel(state.command);
    assert.deepEqual(await counts(db), [1,1,1,1,0,0,0]);
    await save(journal, wrong);
  } finally { await db.close(); }
});

test('global identity, receipt/event-key and mode collisions reject without partial stage', async () => {
  const db = memory(); const journal = createSharedAccountJournal(db);
  try {
    const first = bank('first'); await save(journal, first); await save(journal, cash('cash'));
    const next = bank('next'); const before = await rows(db);
    for (const input of [
      { ...next, accountId: first.accountId },
      { ...next, operationKey: 'opening:cash' },
      { ...next, opening: { ...opening('next'), operationKey: 'create:cash' } },
      { ...next, opening: { ...opening('next'), eventId: 'event:cash' } },
      { ...next, opening: { ...opening('next'), entryId: 'entry:cash' } },
      { ...next, paymentModes: [{ ...first.paymentModes[0] }] },
      { ...cash('new-cash'), opening: { ...opening('new-cash'), operationKey: first.operationKey } },
    ]) await assert.rejects(journal.stage(input));
    assert.deepEqual(await rows(db), before);
  } finally { await db.close(); }
});

for (const cut of ['INSERT INTO accounts(', 'INSERT INTO ledger_events(', 'INSERT INTO ledger_entries(', 'INSERT INTO bank_payment_modes(',
  'INSERT INTO account_create_operations(', 'INSERT INTO bank_create_evidence(', 'UPDATE pending_account_create SET phase=']) {
  test('Bank commit rolls back on ' + cut + ' and exact retry succeeds', async () => {
    let fail = false;
    const db = memory(sql => fail && sql.startsWith(cut)); const journal = createSharedAccountJournal(db); const input = bank('b');
    try {
      const prepared = await journal.stage(input); fail = true;
      await assert.rejects(journal.commit(input)); fail = false;
      assert.deepEqual(await journal.inspect(), prepared);
      assert.deepEqual(await counts(db), [0,0,0,0,0,0,1]);
      await journal.commit(input); await journal.acknowledge(input);
      assert.deepEqual(await counts(db), [1,1,1,1,8,1,0]);
    } finally { await db.close(); }
  });
}

for (const defect of ['missing-mode', 'changed-mode', 'changed-opening', 'changed-name', 'unreceipted-account', 'corrupt-slot']) {
  test('mixed V3 corrupt ' + defect + ' fails closed on reopen, preserving fixture rows', async () => fixture(async path => {
    const db = createGuardedSharedAccountDatabase(async () => driver(path)); const journal = createSharedAccountJournal(db);
    try {
      const input = bank('b'); await save(journal, input);
      if (defect === 'corrupt-slot') await journal.stage(bank('pending'));
      await db.write(async s => {
        if (defect === 'missing-mode') await s.run('DELETE FROM bank_payment_modes WHERE position=0', []);
        else if (defect === 'changed-mode') await s.run("UPDATE bank_payment_modes SET nickname='Changed' WHERE position=0", []);
        else if (defect === 'changed-opening') await s.run('UPDATE ledger_entries SET minor_units=-1', []);
        else if (defect === 'changed-name') await s.run("UPDATE accounts SET name='Changed' WHERE id='b'", []);
        else if (defect === 'unreceipted-account') await s.run("INSERT INTO accounts VALUES ('unknown','Fixture','bank','INR','active')", []);
        else await s.run("UPDATE pending_account_create SET command_json='{}'", []);
      });
      const before = await rows(db); await db.close();
      await assert.rejects(db.initialize());
      const raw = new DatabaseSync(path);
      try { assert.deepEqual(tables.map(table => raw.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()), before); }
      finally { raw.close(); }
    } finally { await db.close(); }
  }));
}

test('verified empty V2 Cash upgrade retains exact receipts and allows mixed V3 writes', async () => fixture(async path => {
  const legacy = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const db = createGuardedSharedAccountDatabase(async () => driver(path));
  try {
    const old = cash('old'); const v2 = createCashJournal(legacy);
    await v2.stage(old); await v2.commit(old); await v2.acknowledge(old);
    const original = await legacy.read(s => s.all('SELECT * FROM account_create_operations', []));
    await legacy.close();
    const journal = createSharedAccountJournal(db);
    assert.deepEqual(await journal.inspect(), { status: 'empty' });
    assert.equal((await journal.list())[0].balance.minorUnits, 1250);
    await save(journal, { ...bank('new', '0.00'), paymentModes: [] });
    assert.deepEqual(await db.read(s => s.all('SELECT * FROM account_create_operations WHERE payload_version=1', [])), original);
    assert.deepEqual(await counts(db), [2,1,1,2,0,1,0]);
  } finally { await legacy.close(); await db.close(); }
}));
