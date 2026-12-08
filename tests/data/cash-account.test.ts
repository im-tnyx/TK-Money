import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { prepareCashCreate, type CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    close: async () => { db.close(); } };
}
const command = (suffix = '1', amount = '12.50'): CashCreateCommand => ({ kind: 'cash', name: ' Fixture ', currency: 'INR',
  openingAmount: amount, effectiveDate: '2026-12-07', operationKey: 'create-' + suffix, accountId: 'account-' + suffix,
  opening: amount === '0' ? null : { eventId: 'event-' + suffix, entryId: 'entry-' + suffix, operationKey: 'opening-' + suffix, recordedAt: '2026-12-07T12:00:00.000Z' } });
const tables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations'] as const;
async function counts(db: ReturnType<typeof createSqliteDatabase>) {
  return db.read(async s => Promise.all(tables.map(async table => (await s.first<{ n: number }>('SELECT count(*) AS n FROM ' + table, []))?.n)));
}

test('Cash command validates exact fields, amount, type, currency and explicit dates', () => {
  const valid = command();
  const parsed = prepareCashCreate(valid);
  assert.equal(parsed.account.name, 'Fixture'); assert.equal(parsed.amount.minorUnits, 1250);
  assert.equal(parsed.canonicalPayload, prepareCashCreate({ ...valid, openingAmount: '012.5' }).canonicalPayload);
  for (const value of [{ ...valid, kind: 'bank' }, { ...valid, paymentModes: [] }, { ...valid, openingAmount: '' },
    { ...valid, openingAmount: '-1' }, { ...valid, openingAmount: '1.001' }, { ...valid, openingAmount: '90071992547409.92' },
    { ...valid, currency: 'JPY' }, { ...valid, effectiveDate: '2026-02-30' }, { ...valid, opening: null },
    { ...valid, name: ' ' }, { ...valid, operationKey: '' }, { ...valid, openingAmount: '0' }]) assert.throws(() => prepareCashCreate(value));
  assert.equal(prepareCashCreate(command('0', '0')).opening, null);
});

test('positive and zero opening persist and replay after reopening', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-cash-'));
  const db = createSqliteDatabase(async () => driver(join(dir, 'fixture.db')));
  const repo = createCashRepository(db);
  try {
    assert.deepEqual(await repo.create(command()), { status: 'created', accountId: 'account-1' });
    assert.deepEqual(await repo.create(command('2', '0')), { status: 'created', accountId: 'account-2' });
    assert.deepEqual(await counts(db), [2, 1, 1, 2]);
    await db.close();
    const retry = { ...command('new'), operationKey: 'create-1', openingAmount: '012.5' };
    assert.deepEqual(await repo.create(retry), { status: 'replayed', accountId: 'account-1' });
    assert.deepEqual(await repo.create(command('2', '0')), { status: 'replayed', accountId: 'account-2' });
    assert.deepEqual(await repo.create({ ...retry, openingAmount: '13' }), { status: 'conflict' });
    assert.deepEqual(await repo.create({ ...retry, effectiveDate: '2026-12-06' }), { status: 'conflict' });
    assert.deepEqual((await repo.list()).map(row => [row.account.id, row.balance.minorUnits]), [['account-1', 1250], ['account-2', 0]]);
    assert.deepEqual(await counts(db), [2, 1, 1, 2]);
  } finally { await db.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('concurrent equivalent retries commit one account; edited payload conflicts', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  try {
    const results = await Promise.all([repo.create(command()), repo.create(command()), repo.create({ ...command(), name: 'Other' })]);
    assert.deepEqual(results.map(r => r.status), ['created', 'replayed', 'conflict']);
    assert.deepEqual(await counts(db), [1, 1, 1, 1]);
  } finally { await db.close(); }
});

test('each injected write failure rolls back account, opening and replay record', async () => {
  for (let failAt = 1; failAt <= 4; failAt++) {
    let calls = 0;
    const db = createSqliteDatabase(async () => {
      const base = driver(':memory:');
      return { ...base, run: async (sql, params) => { const result = await base.run(sql, params); if (++calls === failAt) throw Error('fixture failure'); return result; } };
    });
    const repo = createCashRepository(db);
    try { await assert.rejects(repo.create(command())); assert.deepEqual(await counts(db), [0, 0, 0, 0]);
      assert.deepEqual(await repo.create(command()), { status: 'created', accountId: 'account-1' });
    } finally { await db.close(); }
  }
});

/** Fixture for a previously committed opening, not a new policy-admitted write. */
async function insertLegacyOpening(db: ReturnType<typeof createSqliteDatabase>, input: CashCreateCommand) {
  const plan = prepareCashCreate(input);
  const { account, opening } = plan;
  assert.ok(opening);
  await db.write(async s => {
    await s.run('INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)', [account.id, account.name, account.type, account.currency, account.status]);
    await s.run('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
      [opening.eventId, 'opening', opening.effectiveDate, opening.recordedAt, opening.operationKey]);
    await s.run('INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)',
      [opening.entryId, opening.eventId, account.id, account.currency, plan.amount.minorUnits]);
    await s.run('INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)',
      [plan.operationKey, 1, plan.canonicalPayload, account.id]);
  });
}

test('reject identity collisions and aggregate overflow without partial records', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  try {
    await insertLegacyOpening(db, command('1', '90071992547409.91'));
    await assert.rejects(repo.create(command('2', '0.01')));
    await assert.rejects(repo.create({ ...command('2', '0'), accountId: 'account-1' }));
    assert.deepEqual(await counts(db), [1, 1, 1, 1]);
  } finally { await db.close(); }
});

test('list isolates Cash and fails closed on unsupported or corrupt history', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  try {
    await db.write(s => s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['bank', 'Bank fixture', 'bank', 'USD', 'active']));
    await repo.create(command());
    assert.deepEqual((await repo.list()).map(r => r.account.type), ['cash']);
    await db.write(s => s.run('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)', ['bad', 'opening', '2026-12-07', '2026-12-07T12:00:00.000Z', 'bad-key']));
    await assert.rejects(repo.list()); await assert.rejects(repo.create(command('2')));
    await assert.rejects(repo.create(command()));
    assert.deepEqual(await counts(db), [2, 2, 1, 1]);
  } finally { await db.close(); }
});

test('replay survives renamed or archived result and rejects missing opening evidence', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  try {
    await repo.create(command('zero', '0'));
    await db.write(s => s.run('UPDATE accounts SET name=?,status=? WHERE id=?', ['Renamed fixture', 'archived', 'account-zero']));
    assert.deepEqual(await repo.create(command('zero', '0')), { status: 'replayed', accountId: 'account-zero' });
    await repo.create(command());
    await db.write(s => s.run('DELETE FROM ledger_entries WHERE id=?', ['entry-1']));
    await assert.rejects(repo.create(command()));
  } finally { await db.close(); }
});

test('uncertain commit response recovers original result after fresh connection', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-cash-recovery-'));
  const path = join(dir, 'fixture.db');
  let commits = 0;
  const db = createSqliteDatabase(async () => {
    const base = driver(path);
    return { ...base, exec: async sql => {
      await base.exec(sql);
      if (sql === 'COMMIT' && ++commits === 2) throw Error('lost response');
    } };
  });
  const recovered = createSqliteDatabase(async () => driver(path));
  try {
    await assert.rejects(createCashRepository(db).create(command()));
    await assert.rejects(db.initialize());
    assert.deepEqual(await createCashRepository(recovered).create(command()), { status: 'replayed', accountId: 'account-1' });
    assert.deepEqual(await counts(recovered), [1, 1, 1, 1]);
  } finally { await db.close(); await recovered.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('currency-separated balances and unsupported special account fail closed', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  try {
    await repo.create(command());
    await repo.create({ ...command('usd'), currency: 'USD' });
    assert.deepEqual((await repo.list()).map(r => [r.balance.currency, r.balance.minorUnits]), [['INR', 1250], ['USD', 1250]]);
    await db.write(s => s.run('INSERT INTO accounts VALUES (?,?,?,?,?)', ['card', 'Card fixture', 'credit-card', 'INR', 'active']));
    await assert.rejects(repo.list()); await assert.rejects(repo.create(command('3')));
    assert.deepEqual(await counts(db), [3, 2, 2, 2]);
  } finally { await db.close(); }
});

test('new Cash admission rejects overlength names but existing receipts still replay', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  const max = 'n'.repeat(30);
  const legacy = { ...command('legacy', '0'), name: max + 'x' };
  try {
    await assert.rejects(repo.create(legacy), { name: 'SqliteFoundationError', code: 'transaction' });
    await assert.rejects(repo.create({ ...legacy, name: max + ' ' }), { name: 'SqliteFoundationError', code: 'transaction' });
    assert.deepEqual(await counts(db), [0, 0, 0, 0]);
    await repo.create({ ...command('new', '0'), name: max });
    // Emulate a historical receipt/account written before the new admission rule.
    const plan = prepareCashCreate(legacy);
    await db.write(async s => {
      await s.run('INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)', [legacy.accountId, legacy.name, 'cash', 'INR', 'active']);
      await s.run('INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)', [legacy.operationKey, 1, plan.canonicalPayload, legacy.accountId]);
    });
    assert.deepEqual(await repo.create(legacy), { status: 'replayed', accountId: legacy.accountId });
    assert.equal((await repo.list()).find(row => row.account.id === legacy.accountId)?.account.name, legacy.name);
    assert.deepEqual(await counts(db), [2, 0, 0, 2]);
  } finally { await db.close(); }
});

test('new Cash writes enforce amount cap; exact legacy over-limit receipts still replay', async () => {
  const db = createSqliteDatabase(async () => driver(':memory:'));
  const repo = createCashRepository(db);
  const legacy = command('legacy', '10000000.00');
  try {
    for (const input of [legacy, command('raw', '00000000.01'), command('excess', '9999999.999')]) {
      await assert.rejects(repo.create(input));
      assert.deepEqual(await counts(db), [0, 0, 0, 0]);
    }
    await assert.rejects(repo.create(legacy), error => error instanceof SqliteFoundationError && error.code === 'transaction');
    const max = command('max', '9999999.99');
    assert.equal((await repo.create(max)).status, 'created');
    await insertLegacyOpening(db, legacy);
    assert.deepEqual(await repo.create(legacy), { status: 'replayed', accountId: legacy.accountId });
    assert.equal((await repo.create({ ...legacy, openingAmount: '10000000.01' })).status, 'conflict');
    assert.deepEqual((await repo.list()).map(row => row.balance.minorUnits).sort((a, b) => a - b), [999999999, 1000000000]);
    assert.deepEqual(await counts(db), [2, 2, 2, 2]);
  } finally { await db.close(); }
});
