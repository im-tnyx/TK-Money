import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSharedAccountJournal, createSharedV4AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createIsolatedBankLifecycleRepository } from '../../src/data/accounts/bank-lifecycle-repository';
import { readSharedAccountHistory, readSharedV4AccountHistory } from '../../src/data/accounts/shared-account-history';
import { createGuardedSharedAccountDatabase, createGuardedSharedV4AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import type { SqliteDriver, SqliteValue } from '../../src/data/sqlite/database';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { SharedCreateCommand, SharedAccountRepository } from '../../src/features/accounts/application/shared-account-repository';

const opening = (id: string) => ({ eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: '2026-12-08T00:00:00.000Z' });
const bank = (id: string, amount = '0.00'): BankCreateCommand => ({ kind: 'bank', accountId: id, name: 'Synthetic Bank',
  currency: 'INR', openingAmount: amount, operationKey: 'create:' + id, effectiveDate: '2026-12-08',
  opening: amount === '0.00' ? null : opening(id), paymentModes: [{ id: id + ':upi', name: 'Daily', kind: 'upi' },
    { id: id + ':cheque', name: 'Cheque', kind: 'cheque' }] });
const cash = (id: string): CashCreateCommand => ({ kind: 'cash', accountId: id, name: 'Synthetic Cash',
  currency: 'INR', openingAmount: '12.50', operationKey: 'create:' + id, effectiveDate: '2026-12-08', opening: opening(id) });
const rename = (id: string, revision = 0, key = 'rename:' + id) => ({ kind: 'bank.rename', accountId: id,
  expectedRevision: revision, operationKey: key, name: 'Renamed Bank' });
const remove = (id: string, revision = 0) => ({ kind: 'bank.mode.delete', accountId: id,
  expectedRevision: revision, operationKey: 'delete:' + id, modeId: id + ':upi' });

function driver(path: string, beforeRun?: (sql: string) => void): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { beforeRun?.(sql); return { changes: Number(db.prepare(sql).run(...params).changes) }; },
    close: async () => { db.close(); } };
}
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-shared-v4-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const open = (path: string, beforeRun?: (sql: string) => void) => createGuardedSharedV4AccountDatabase(async () => driver(path, beforeRun));
type Database = ReturnType<typeof open>;
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_create_evidence',
  'bank_payment_modes','bank_lifecycle_operations','bank_mode_identities','pending_account_create'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
async function save(journal: SharedAccountRepository, command: SharedCreateCommand) {
  assert.equal((await journal.stage(command)).status, 'prepared');
  assert.equal((await journal.commit(command)).status, 'committed');
  assert.ok((await journal.list()).some(row => row.account.id === command.accountId));
  await journal.acknowledge(command);
}

test('one V4 manager retains migrated Cash and Bank history, accepts new creates and projects current verified Bank metadata', async () => fixture(async path => {
  const v3 = createGuardedSharedAccountDatabase(async () => driver(path));
  const v4 = open(path);
  try {
    await save(createSharedAccountJournal(v3), bank('old', '-12.34'));
    await save(createSharedAccountJournal(v3), cash('cash'));
    await v3.close();
    const journal = createSharedV4AccountJournal(v4);
    const lifecycle = createIsolatedBankLifecycleRepository(v4);
    const original = bank('old', '-12.34');
    const before = await rows(v4);
    assert.equal((await journal.list()).find(row => row.account.id === 'old')?.bankRevision, 0);
    assert.equal((await lifecycle.manage(rename('old'))).status, 'committed');
    assert.equal((await lifecycle.manage(remove('old', 1))).status, 'committed');
    const changed = await readSharedV4AccountHistory(v4, 'old');
    assert.equal(changed?.account.name, 'Renamed Bank');
    assert.equal(changed?.balance.minorUnits, -1234);
    assert.equal(changed?.bankRevision, 2);
    assert.deepEqual(changed?.paymentModes, [original.paymentModes[1]]);
    assert.equal(changed?.movements.length, 1);
    const after = await rows(v4);
    for (const index of [1,2,3,4]) assert.deepEqual(after[index], before[index]);
    assert.deepEqual(await journal.stage(original), { status: 'replayed', accountId: 'old' });
    assert.deepEqual(await rows(v4), after);
    await save(journal, bank('new'));
    await save(journal, cash('new-cash'));
    assert.equal((await journal.manageCash({ kind: 'cash.rename', accountId: 'cash', expectedName: 'Synthetic Cash', name: 'Renamed Cash' })).status, 'updated');
    assert.equal((await lifecycle.manage({ kind: 'bank.archive', accountId: 'new', expectedRevision: 0, operationKey: 'archive:new' })).status, 'committed');
    assert.equal(await readSharedV4AccountHistory(v4, 'new'), null);
    const list = await journal.list();
    assert.equal(list.length, 4);
    assert.equal(list.find(row => row.account.id === 'new')?.account.status, 'archived');
    assert.equal(list.find(row => row.account.id === 'cash')?.bankRevision, undefined);
    assert.equal(list.find(row => row.account.id === 'old')?.bankRevision, 2);
    await v4.close();
    assert.deepEqual(await journal.list(), list);
    await assert.rejects(createSharedAccountJournal(v4).inspect());
    await assert.rejects(readSharedAccountHistory(v4, 'old'));
  } finally { await v3.close(); await v4.close(); }
}));

for (const kind of ['cash','bank'] as const) {
  for (const phase of ['prepared','committed'] as const) {
    test('V4 ' + kind + ' ' + phase + ' slot survives exclusive reopen and blocks lifecycle or detail reads until explicit recovery', async () => fixture(async path => {
      const db = open(path);
      const journal = createSharedV4AccountJournal(db);
      const lifecycle = createIsolatedBankLifecycleRepository(db);
      const command = kind === 'cash' ? cash('pending') : bank('pending', '-12.34');
      try {
        await save(journal, bank('existing'));
        await lifecycle.manage(rename('existing'));
        await journal.stage(command);
        if (phase === 'committed') await journal.commit(command);
        const before = await rows(db), pending = await journal.inspect();
        await db.close();
        assert.deepEqual(await journal.inspect(), pending);
        assert.deepEqual(await rows(db), before);
        await assert.rejects(lifecycle.manage(rename('existing', 1, 'blocked')));
        await assert.rejects(journal.manageCash({ kind: 'cash.rename', accountId: 'pending', expectedName: 'Synthetic Cash', name: 'Blocked' }));
        await assert.rejects(readSharedV4AccountHistory(db, 'existing'));
        await assert.rejects(journal.stage(bank('other')));
        assert.deepEqual(await rows(db), before);
        if (phase === 'prepared' && kind === 'cash') await journal.cancel(command);
        else {
          if (phase === 'prepared') assert.equal((await journal.commit(command)).status, 'committed');
          assert.equal((await journal.commit(command)).status, 'committed');
          assert.ok((await journal.list()).some(row => row.account.id === command.accountId));
          await journal.acknowledge(command);
        }
        assert.deepEqual(await journal.inspect(), { status: 'empty' });
        assert.equal((await lifecycle.manage(rename('existing', 1, 'after-recovery'))).status, 'committed');
        assert.equal((await readSharedV4AccountHistory(db, 'existing'))?.bankRevision, 1);
      } finally { await db.close(); }
    }));
  }
}

test('creation admission rejects lifecycle key collisions and permanently reserved mode IDs before staging', async () => fixture(async path => {
  const db = open(path);
  const journal = createSharedV4AccountJournal(db);
  const lifecycle = createIsolatedBankLifecycleRepository(db);
  try {
    await save(journal, bank('old'));
    assert.equal((await lifecycle.manage(remove('old'))).status, 'committed');
    const before = await rows(db);
    const b = bank('new', '-12.34'), c = cash('new-cash');
    for (const command of [
      { ...b, operationKey: 'delete:old' }, { ...c, operationKey: 'delete:old' },
      { ...b, opening: { ...opening('new'), operationKey: 'delete:old' } },
      { ...c, opening: { ...opening('new-cash'), operationKey: 'delete:old' } },
      { ...b, paymentModes: [{ ...b.paymentModes[0], id: 'old:upi' }] },
      { ...b, paymentModes: [{ ...b.paymentModes[0], id: 'old:cheque' }] },
    ]) {
      await assert.rejects(journal.stage(command));
      assert.deepEqual(await journal.inspect(), { status: 'empty' });
      assert.deepEqual(await rows(db), before);
    }
    await save(journal, b);
    assert.equal((await journal.list()).find(row => row.account.id === b.accountId)?.bankRevision, 0);
  } finally { await db.close(); }
}));

test('V4 Bank create failure after mode reservation rolls back all records, keeps exact prepared slot and retries only explicitly', async () => fixture(async path => {
  let fail = false;
  const db = open(path, sql => {
    if (fail && sql.startsWith('INSERT INTO bank_create_evidence')) throw new Error('Synthetic receipt failure');
  });
  const journal = createSharedV4AccountJournal(db);
  const command = bank('pending', '-12.34');
  try {
    await journal.stage(command);
    const before = await rows(db);
    fail = true; await assert.rejects(journal.commit(command)); fail = false;
    assert.deepEqual(await rows(db), before);
    await db.close();
    assert.equal((await journal.inspect()).status, 'prepared');
    assert.equal((await journal.commit(command)).status, 'committed');
    await journal.list(); await journal.acknowledge(command);
    assert.equal((await rows(db))[7].length, 2);
  } finally { await db.close(); }
}));

test('V4 reopen refuses corrupted slot and forged lifecycle metadata on the pending committed Bank', async () => fixture(async path => {
  const db = open(path);
  const journal = createSharedV4AccountJournal(db);
  const command = bank('pending');
  try {
    await journal.stage(command); await journal.commit(command);
    const before = await rows(db);
    await db.write(s => s.run("UPDATE pending_account_create SET command_json='{}'", []));
    await db.close();
    await assert.rejects(db.initialize());
    const raw = new DatabaseSync(path);
    try {
      assert.equal(raw.prepare('PRAGMA user_version').get()?.user_version, 4);
      assert.equal(raw.prepare('SELECT command_json FROM pending_account_create').get()?.command_json, '{}');
      const retained = before[8][0] as { command_json: string };
      raw.prepare('UPDATE pending_account_create SET command_json=?').run(retained.command_json);
      // Force an otherwise valid no-op receipt into a pending create fixture by
      // temporarily removing the slot in the disposable file. Reinsert exact bytes.
      raw.exec('BEGIN IMMEDIATE');
      const slot = raw.prepare('SELECT * FROM pending_account_create').get()!;
      raw.exec('DELETE FROM pending_account_create');
      const json = JSON.stringify({ accountId: 'pending', operationKey: 'forged', expectedRevision: 0, kind: 'bank.rename', name: 'Synthetic Bank' });
      raw.prepare('INSERT INTO bank_lifecycle_operations VALUES (?,?,?,?,?,?,?,?,?,?)').run('forged','pending','bank',1,1,'bank.rename',json,0,0,'unchanged');
      raw.prepare('INSERT INTO pending_account_create VALUES (?,?,?,?,?,?,?,?,?)').run(
        slot.slot_id,slot.journal_version,slot.account_kind,slot.operation_key,slot.command_json,slot.payload_version,slot.canonical_payload,slot.phase,slot.result_account_id);
      raw.exec('COMMIT');
    } finally { raw.close(); }
    await assert.rejects(db.initialize());
  } finally { await db.close(); }
}));
