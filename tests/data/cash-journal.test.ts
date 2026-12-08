import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { prepareCashCreate, type CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); }, first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
const command = (id = 'a', zero = false): CashCreateCommand => ({ kind: 'cash', name: 'Fixture', currency: 'INR', openingAmount: zero ? '0.00' : '12.50',
  effectiveDate: '2026-12-07', accountId: id, operationKey: 'create-' + id, opening: zero ? null : { eventId: 'event-' + id, entryId: 'entry-' + id,
    operationKey: 'opening-' + id, recordedAt: '2026-12-07T12:00:00.000Z' } });
const memory = () => createSqliteDatabase(async () => driver(':memory:'), CASH_JOURNAL_MIGRATIONS);
async function counts(db: ReturnType<typeof createSqliteDatabase>) {
  return db.read(async s => Promise.all(['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'pending_cash_create'].map(async table =>
    (await s.first<{ n: number }>('SELECT count(*) AS n FROM ' + table, []))?.n)));
}

test('opt-in v2 migration preserves v1 financial history and prevents legacy writes/downgrade', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-upgrade-')); const path = join(dir, 'fixture.db');
  const v1 = createSqliteDatabase(async () => driver(path)); const v2 = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  try {
    await createCashRepository(v1).create(command('old')); await v1.close();
    assert.deepEqual(await createCashJournal(v2).inspect(), { status: 'empty' });
    assert.equal((await v2.read(s => s.first<{user_version: number}>('PRAGMA user_version', [])))?.user_version, 2);
    assert.deepEqual(await counts(v2), [1, 1, 1, 1, 0]);
    const legacy = createCashRepository(v2);
    await assert.rejects(legacy.create(command('new')));
    await assert.rejects(legacy.manage({ kind: 'cash.rename', accountId: 'old', expectedName: 'Fixture', name: 'Renamed' }));
    await assert.rejects(legacy.manage({ kind: 'cash.archive', accountId: 'old', expectedName: 'Fixture' }));
    assert.equal((await legacy.list())[0].account.name, 'Fixture');
    await assert.rejects(createCashJournal(v2).stage(command('old')));
    await v2.close(); await assert.rejects(v1.initialize());
  } finally { await v1.close(); await v2.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('prepared command survives reopen, inspect never posts, explicit commit and acknowledgment preserve receipt', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-')); const path = join(dir, 'fixture.db');
  const open = () => createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const first = open(); const second = open(); const third = open(); const input = command();
  try {
    const staged = await createCashJournal(first).stage(input);
    assert.deepEqual(staged, { status: 'prepared', command: input }); assert.ok(Object.isFrozen(staged));
    assert.deepEqual(await counts(first), [0, 0, 0, 0, 1]); await first.close();
    const journal = createCashJournal(second); assert.deepEqual(await journal.inspect(), staged);
    assert.deepEqual(await counts(second), [0, 0, 0, 0, 1]);
    const saved = await journal.commit(input); assert.deepEqual(saved, { status: 'committed', command: input, accountId: 'a' });
    assert.deepEqual(await journal.commit(input), saved); assert.deepEqual(await counts(second), [1, 1, 1, 1, 1]); await second.close();
    const recovered = createCashJournal(third); assert.deepEqual(await recovered.inspect(), saved);
    assert.equal((await createCashRepository(third).list())[0].balance.minorUnits, 1250);
    await assert.rejects(recovered.cancel(input)); await recovered.acknowledge(input);
    assert.deepEqual(await recovered.inspect(), { status: 'empty' }); assert.deepEqual(await counts(third), [1, 1, 1, 1, 0]);
    await assert.rejects(recovered.stage(input)); await assert.rejects(recovered.commit(input));
  } finally { await first.close(); await second.close(); await third.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('zero opening remains explicit and commits account, receipt and marker without ledger rows', async () => {
  const db = memory(); const journal = createCashJournal(db); const input = command('zero', true);
  try {
    await journal.stage(input); await journal.commit(input);
    assert.deepEqual(await counts(db), [1, 0, 0, 1, 1]); assert.equal((await createCashRepository(db).list())[0].balance.minorUnits, 0);
    await journal.acknowledge(input); assert.deepEqual(await counts(db), [1, 0, 0, 1, 0]);
  } finally { await db.close(); }
});

test('single-slot full-command snapshot normalizes exact money and blocks conflicting or stale commands', async () => {
  const db = memory(); const journal = createCashJournal(db); const input = command();
  try {
    const first = await journal.stage({ ...input, name: ' Fixture ', openingAmount: '012.5' });
    assert.deepEqual(first, { status: 'prepared', command: input });
    assert.deepEqual(await journal.stage(input), first);
    for (const wrong of [command('b'), { ...input, effectiveDate: '2026-12-08' }, { ...input, opening: { ...input.opening!, entryId: 'different' } }]) {
      await assert.rejects(journal.stage(wrong)); await assert.rejects(journal.commit(wrong)); await assert.rejects(journal.cancel(wrong));
    }
    await assert.rejects(journal.acknowledge(input)); assert.deepEqual(await journal.inspect(), first); assert.deepEqual(await counts(db), [0, 0, 0, 0, 1]);
    await journal.cancel(input); assert.deepEqual(await counts(db), [0, 0, 0, 0, 0]);
    await assert.rejects(journal.commit(input)); await journal.stage(command('b'));
  } finally { await db.close(); }
});

test('concurrent stages and commits serialize; exactly one slot and financial result', async () => {
  const db = memory(); const journal = createCashJournal(db);
  try {
    const stages = await Promise.allSettled([journal.stage(command()), journal.stage(command()), journal.stage(command('other'))]);
    assert.deepEqual(stages.map(x => x.status), ['fulfilled', 'fulfilled', 'rejected']);
    const results = await Promise.all([journal.commit(command()), journal.commit(command())]); assert.deepEqual(results[0], results[1]);
    assert.deepEqual(await counts(db), [1, 1, 1, 1, 1]);
  } finally { await db.close(); }
});

test('each financial write failure including marker rolls back to prepared with no phantom balance', async () => {
  for (let failure = 1; failure <= 5; failure++) {
    let writes = 0; let inject = false;
    const db = createSqliteDatabase(async () => { const base = driver(':memory:'); return { ...base, run: async (sql, params) => {
      const result = await base.run(sql, params); if (inject && ++writes === failure) throw Error('fixture write failure'); return result;
    } }; }, CASH_JOURNAL_MIGRATIONS);
    const journal = createCashJournal(db);
    try {
      await journal.stage(command()); inject = true; await assert.rejects(journal.commit(command())); inject = false;
      assert.equal((await journal.inspect()).status, 'prepared'); assert.deepEqual(await counts(db), [0, 0, 0, 0, 1]);
      assert.equal((await journal.commit(command())).status, 'committed'); assert.deepEqual(await counts(db), [1, 1, 1, 1, 1]);
    } finally { await db.close(); }
  }
});

test('stage response lost after COMMIT: fresh manager finds prepared and can cancel without posting', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-stage-loss-')); const path = join(dir, 'fixture.db');
  let lose = false;
  const db = createSqliteDatabase(async () => { const base = driver(path); return { ...base, exec: async sql => {
    await base.exec(sql); if (lose && sql === 'COMMIT') { lose = false; throw Error('lost response'); }
  } }; }, CASH_JOURNAL_MIGRATIONS);
  const next = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  try {
    await db.initialize(); lose = true; await assert.rejects(createCashJournal(db).stage(command()));
    await assert.rejects(db.initialize()); const journal = createCashJournal(next);
    assert.equal((await journal.inspect()).status, 'prepared'); assert.deepEqual(await counts(next), [0, 0, 0, 0, 1]);
    await journal.cancel(command()); assert.deepEqual(await counts(next), [0, 0, 0, 0, 0]);
  } finally { await db.close(); await next.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('financial commit response lost: committed marker and receipt recover without another account', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-commit-loss-')); const path = join(dir, 'fixture.db'); let lose = false;
  const db = createSqliteDatabase(async () => { const base = driver(path); return { ...base, exec: async sql => {
    await base.exec(sql); if (lose && sql === 'COMMIT') { lose = false; throw Error('lost response'); }
  } }; }, CASH_JOURNAL_MIGRATIONS);
  const next = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  try {
    const first = createCashJournal(db); await first.stage(command()); lose = true; await assert.rejects(first.commit(command()));
    const recovered = createCashJournal(next); const state = await recovered.inspect(); assert.equal(state.status, 'committed');
    assert.deepEqual(await recovered.commit(command()), state); assert.deepEqual(await counts(next), [1, 1, 1, 1, 1]);
    await recovered.acknowledge(command()); assert.deepEqual(await counts(next), [1, 1, 1, 1, 0]);
  } finally { await db.close(); await next.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('malformed command JSON or contradictory prepared evidence blocks every recovery action', async () => {
  for (const corrupt of ['json', 'account', 'payload'] as const) {
    const db = memory(); const journal = createCashJournal(db);
    try {
      await journal.stage(command());
      await db.write(async s => {
        if (corrupt === 'json') await s.run('UPDATE pending_cash_create SET command_json=?', ['{"unknown":true}']);
        if (corrupt === 'payload') await s.run('UPDATE pending_cash_create SET canonical_payload=?', ['{}']);
        if (corrupt === 'account') await s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['a', 'Fixture', 'cash', 'INR', 'active']);
      });
      const before = await counts(db);
      await assert.rejects(journal.inspect()); await assert.rejects(journal.stage(command())); await assert.rejects(journal.commit(command()));
      await assert.rejects(journal.cancel(command())); await assert.rejects(journal.acknowledge(command())); assert.deepEqual(await counts(db), before);
    } finally { await db.close(); }
  }
});

test('committed phase with missing receipt or modified opening cannot be acknowledged', async () => {
  for (const corrupt of ['receipt', 'opening'] as const) {
    const db = memory(); const journal = createCashJournal(db);
    try {
      await journal.stage(command()); await journal.commit(command());
      await db.write(async s => { if (corrupt === 'receipt') await s.run('DELETE FROM account_create_operations', []);
        else await s.run('UPDATE ledger_entries SET minor_units=?', [999]); });
      await assert.rejects(journal.inspect()); await assert.rejects(journal.acknowledge(command())); await assert.rejects(journal.commit(command()));
      assert.equal((await counts(db))[4], 1);
    } finally { await db.close(); }
  }
});

test('creation and opening operation keys cannot collide across command families', async () => {
  const db = memory(); const journal = createCashJournal(db);
  try {
    await journal.stage(command()); await journal.commit(command()); await journal.acknowledge(command());
    const other = command('b');
    for (const invalid of [{ ...other, operationKey: other.opening!.operationKey }, { ...other, operationKey: command().opening!.operationKey },
      { ...other, opening: { ...other.opening!, operationKey: command().operationKey } }]) await assert.rejects(journal.stage(invalid));
    assert.deepEqual(await counts(db), [1, 1, 1, 1, 0]);
  } finally { await db.close(); }
});

test('v1 default does not gain pending table; journal cannot silently upgrade it', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  try { await assert.rejects(createCashJournal(db).inspect());
    assert.equal(await db.read(s => s.first("SELECT name FROM sqlite_schema WHERE name='pending_cash_create'", [])), null);
    assert.equal((await createCashRepository(db).create(command())).status, 'created');
  } finally { await db.close(); }
});

test('acknowledgment response lost: reopen shows empty slot and permanent receipt prevents a second create', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-ack-loss-')); const path = join(dir, 'fixture.db'); let lose = false;
  const db = createSqliteDatabase(async () => { const base = driver(path); return { ...base, exec: async sql => {
    await base.exec(sql); if (lose && sql === 'COMMIT') { lose = false; throw Error('lost acknowledgment'); }
  } }; }, CASH_JOURNAL_MIGRATIONS);
  const next = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  try {
    const first = createCashJournal(db); await first.stage(command()); await first.commit(command()); lose = true;
    await assert.rejects(first.acknowledge(command())); const journal = createCashJournal(next);
    assert.deepEqual(await journal.inspect(), { status: 'empty' }); assert.deepEqual(await counts(next), [1, 1, 1, 1, 0]);
    await assert.rejects(journal.stage(command())); await assert.rejects(journal.commit(command()));
  } finally { await db.close(); await next.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('failed stage and failed cancel preserve authoritative slot state without writing financial rows', async () => {
  let fail = true;
  const db = createSqliteDatabase(async () => { const base = driver(':memory:'); return { ...base, run: async (sql, params) => {
    const result = await base.run(sql, params); if (fail) throw Error('fixture write failure'); return result;
  } }; }, CASH_JOURNAL_MIGRATIONS);
  const journal = createCashJournal(db);
  try {
    await assert.rejects(journal.stage(command())); assert.deepEqual(await counts(db), [0, 0, 0, 0, 0]);
    fail = false; await journal.stage(command()); fail = true; await assert.rejects(journal.cancel(command()));
    assert.equal((await journal.inspect()).status, 'prepared'); assert.deepEqual(await counts(db), [0, 0, 0, 0, 1]);
    fail = false; await journal.cancel(command()); assert.deepEqual(await counts(db), [0, 0, 0, 0, 0]);
  } finally { await db.close(); }
});

test('journal metadata writes preserve ledger and receipts; both pending phases block every account', async () => {
  const db = memory(); const journal = createCashJournal(db);
  const positive = command('positive'); const zero = command('zero', true);
  const rename = { kind: 'cash.rename' as const, accountId: 'positive', expectedName: 'Fixture', name: 'Renamed' };
  const archive = { kind: 'cash.archive' as const, accountId: 'zero', expectedName: 'Fixture' };
  const records = () => db.read(async s => Promise.all(['ledger_events', 'ledger_entries', 'account_create_operations'].map(table => s.all('SELECT * FROM ' + table + ' ORDER BY 1', []))));
  try {
    await journal.stage(positive); await journal.commit(positive); await journal.acknowledge(positive);
    await journal.stage(zero);
    await assert.rejects(journal.manage(rename));
    await assert.rejects(journal.manage(archive));
    await journal.commit(zero);
    const original = await records();
    await assert.rejects(journal.manage(rename));
    await assert.rejects(journal.manage(archive));
    assert.deepEqual(await records(), original);
    assert.equal((await journal.inspect()).status, 'committed');
    await journal.acknowledge(zero);
    assert.equal((await journal.manage(rename)).status, 'updated');
    assert.equal((await journal.manage(rename)).status, 'stale');
    assert.equal((await journal.manage({ ...archive, accountId: 'positive', expectedName: 'Renamed' })).status, 'nonzero-balance');
    assert.equal((await journal.manage(archive)).status, 'updated');
    assert.equal((await journal.manage(archive)).status, 'archived');
    assert.equal((await journal.inspect()).status, 'empty');
    const rows = await createCashRepository(db).list();
    assert.deepEqual(rows.map(row => [row.account.id, row.account.name, row.account.status, row.balance.minorUnits]).sort(), [
      ['positive', 'Renamed', 'active', 1250], ['zero', 'Fixture', 'archived', 0],
    ]);
    assert.deepEqual(await records(), original);
    assert.deepEqual(await counts(db), [2, 1, 1, 2, 0]);
    await assert.rejects(journal.stage(zero));
  } finally { await db.close(); }
});

test('journal lifecycle rejects v1 and malformed durable slot before any metadata changes', async () => {
  const wrong = createSqliteDatabase(async () => driver(':memory:'));
  const rename = { kind: 'cash.rename' as const, accountId: 'a', expectedName: 'Fixture', name: 'Renamed' };
  try {
    await createCashRepository(wrong).create(command());
    await assert.rejects(createCashJournal(wrong).manage(rename));
    assert.equal((await createCashRepository(wrong).list())[0].account.name, 'Fixture');
  } finally { await wrong.close(); }
  const db = memory(); const journal = createCashJournal(db);
  try {
    await journal.stage(command()); await journal.commit(command()); await journal.acknowledge(command());
    await journal.stage(command('b', true));
    await db.write(async s => { await s.run("UPDATE pending_cash_create SET command_json='{}' WHERE slot_id=1", []); });
    await assert.rejects(journal.manage(rename));
    assert.equal((await createCashRepository(db).list())[0].account.name, 'Fixture');
    assert.deepEqual(await counts(db), [1, 1, 1, 1, 1]);
  } finally { await db.close(); }
});

test('new journal stage enforces 30 characters while exact historical pending commands remain recoverable', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-name-policy-')); const path = join(dir, 'fixture.db');
  const open = () => createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const first = open(); const reopened = open(); const max = 'n'.repeat(30);
  const legacy: CashCreateCommand = { kind: 'cash', name: max + 'x', currency: 'INR', openingAmount: '0.00', effectiveDate: '2026-12-07', operationKey: 'create-legacy', accountId: 'legacy', opening: null };
  try {
    const journal = createCashJournal(first);
    await assert.rejects(journal.stage(legacy), { name: 'SqliteFoundationError', code: 'transaction' });
    await assert.rejects(journal.stage({ ...legacy, name: max + ' ' }), { name: 'SqliteFoundationError', code: 'transaction' });
    assert.deepEqual(await counts(first), [0, 0, 0, 0, 0]);
    const accepted = { ...command('accepted', true), name: max };
    assert.equal((await journal.stage(accepted)).status, 'prepared');
    await journal.cancel(accepted);
    // Emulate an exact v1 journal payload staged before this admission policy.
    const plan = prepareCashCreate(legacy);
    await first.write(async s => { await s.run("INSERT INTO pending_cash_create VALUES (1,1,?,?,?,?,'prepared',NULL)", [legacy.operationKey, JSON.stringify(legacy), 1, plan.canonicalPayload]); });
    await first.close();
    const recovered = createCashJournal(reopened);
    assert.deepEqual(await recovered.inspect(), { status: 'prepared', command: legacy });
    assert.deepEqual(await recovered.stage(legacy), { status: 'prepared', command: legacy });
    assert.deepEqual(await recovered.commit(legacy), { status: 'committed', command: legacy, accountId: 'legacy' });
    await recovered.acknowledge(legacy);
    assert.deepEqual(await recovered.inspect(), { status: 'empty' });
    assert.equal((await createCashRepository(reopened).list())[0].account.name, legacy.name);
    assert.deepEqual(await counts(reopened), [1, 0, 0, 1, 0]);
    await assert.rejects(recovered.manage({ kind: 'cash.rename', accountId: 'legacy', expectedName: legacy.name, name: legacy.name }), /maximum 30/);
    assert.equal((await recovered.manage({ kind: 'cash.rename', accountId: 'legacy', expectedName: legacy.name, name: max })).status, 'updated');
    assert.deepEqual(await counts(reopened), [1, 0, 0, 1, 0]);
  } finally { await first.close(); await reopened.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('new stage enforces the amount envelope while exact historical over-limit recovery survives reopen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-journal-amount-policy-')); const path = join(dir, 'fixture.db');
  const open = () => createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
  const first = open(); const reopened = open();
  const source = command('legacy');
  // Exact historical v1 journal JSON ordering and normalization.
  const legacy: CashCreateCommand = { kind: 'cash', name: 'Fixture', currency: 'INR', openingAmount: '10000000.00',
    effectiveDate: source.effectiveDate, operationKey: source.operationKey, accountId: source.accountId, opening: source.opening };
  try {
    const journal = createCashJournal(first);
    for (const input of [legacy, { ...legacy, openingAmount: '00000000.01' }]) {
      await assert.rejects(journal.stage(input), { name: 'SqliteFoundationError', code: 'transaction' });
      assert.deepEqual(await counts(first), [0, 0, 0, 0, 0]);
    }
    const max = { ...command('max'), openingAmount: '9999999.99' };
    assert.equal((await journal.stage(max)).status, 'prepared');
    await journal.cancel(max);
    const plan = prepareCashCreate(legacy);
    await first.write(async s => {
      await s.run("INSERT INTO pending_cash_create VALUES (1,1,?,?,?,?,'prepared',NULL)",
        [legacy.operationKey, JSON.stringify(legacy), 1, plan.canonicalPayload]);
    });
    await first.close();
    const recovered = createCashJournal(reopened);
    assert.deepEqual(await recovered.inspect(), { status: 'prepared', command: legacy });
    assert.deepEqual(await recovered.stage(legacy), { status: 'prepared', command: legacy });
    assert.deepEqual(await recovered.commit(legacy), { status: 'committed', command: legacy, accountId: legacy.accountId });
    await reopened.close();
    assert.deepEqual(await recovered.inspect(), { status: 'committed', command: legacy, accountId: legacy.accountId });
    await recovered.acknowledge(legacy);
    assert.deepEqual(await recovered.inspect(), { status: 'empty' });
    assert.equal((await createCashRepository(reopened).list())[0].balance.minorUnits, 1000000000);
    assert.deepEqual(await counts(reopened), [1, 1, 1, 1, 0]);
  } finally { await first.close(); await reopened.close(); rmSync(dir, { recursive: true, force: true }); }
});
