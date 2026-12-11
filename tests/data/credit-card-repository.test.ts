import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { commitPreparedCreditCardInSession } from '../../src/data/accounts/credit-card-repository';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { createSharedV5AccountJournal, type SharedCreateCommand } from '../../src/data/accounts/shared-account-journal';
import { loadVerifiedV6SharedHistory } from '../../src/data/accounts/shared-storage-evidence';
import { createGuardedCreditCardFixtureDatabase, createGuardedCreditCardHistoryReader,
  createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { CREDIT_CARD_MIGRATIONS } from '../../src/data/sqlite/credit-card-migrations';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { captureNewCreditCardCreate, captureCreditCardCreateSnapshot,
  type CreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/create-codec';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
type Faults = { afterRun?: (sql: string, db: DatabaseSync) => void; afterExec?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => {
      const changes = Number(db.prepare(sql).run(...params).changes);
      faults.afterRun?.(sql, db); return { changes };
    }, close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const raw = (path: string, faults: Faults = {}) => createSqliteDatabase(async () => driver(path, faults), CREDIT_CARD_MIGRATIONS);
const reader = (path: string) => createGuardedCreditCardHistoryReader(async () => driver(path));
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-card-v6-repository-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const cash: SharedCreateCommand = { kind: 'cash', accountId: 'cash', name: 'Cash', currency: 'INR', openingAmount: '100',
  effectiveDate: date, operationKey: 'create:cash', opening: { eventId: 'event:cash', entryId: 'entry:cash', operationKey: 'opening:cash', recordedAt: at } };
const bank: SharedCreateCommand = { kind: 'bank', accountId: 'bank', name: 'Bank', currency: 'INR', openingAmount: '-12.34',
  effectiveDate: date, operationKey: 'create:bank', opening: { eventId: 'event:bank', entryId: 'entry:bank', operationKey: 'opening:bank', recordedAt: at },
  paymentModes: [{ id: 'bank:upi', name: 'Daily', kind: 'upi' }] };
async function populateBasic(path: string) {
  const old = createGuardedSharedV5AccountDatabase(async () => driver(path));
  try {
    const creates = createSharedV5AccountJournal(old);
    for (const command of [cash,bank]) {
      await creates.stage(command); await creates.commit(command); await creates.list(); await creates.acknowledge(command);
    }
    const life = createBankLifecycleJournal(old);
    const rename = { kind: 'bank.rename', accountId: 'bank', operationKey: 'rename:bank', expectedRevision: 0, name: 'Renamed' } as const;
    await life.stage(rename); await life.commit(rename); await creates.list(); await life.acknowledge(rename);
  } finally { await old.close(); }
  const migrate = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await migrate.initialize(); } finally { await migrate.close(); }
}
function card(id = 'card', debt = '25.67', currency: CreditCardCreateCommand['currency'] = 'INR'): CreditCardCreateCommand {
  return { kind: 'credit-card', accountId: id, name: id, currency, creditLimit: '1000',
    availableLimit: { amount: '900', observedAt: at, source: 'manual-confirmed' }, confirmedOpeningDebt: debt,
    billingDay: 31, dueDay: 15, effectiveDate: date, operationKey: 'create:' + id,
    opening: debt === '0' ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } };
}
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_payment_modes','bank_create_evidence',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence','pending_account_create','pending_bank_lifecycle'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(t => s.all('SELECT * FROM ' + t + ' ORDER BY 1', []))));
const slot = (db: Database) => db.read(s => s.first<{ phase: string; result_account_id: string | null }>('SELECT * FROM pending_account_create', []));
const history = (db: Database) => db.write(loadVerifiedV6SharedHistory);
/** Test-only staging and clearance. Production admission/recovery is C5d. */
async function stage(db: Database, value: CreditCardCreateSnapshot) {
  await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,3,'credit-card',?,?,3,?,'prepared',NULL)",
    [value.command.operationKey,value.json,value.canonicalPayload]));
}
async function clearCommittedFixture(db: Database) {
  assert.equal((await slot(db))?.phase, 'committed');
  await db.write(s => s.run("DELETE FROM pending_account_create WHERE phase='committed'", []));
}
const commit = (db: Database, value: CreditCardCreateSnapshot) => db.write(s => commitPreparedCreditCardInSession(s, value.json));

test('Atomic Card commit preserves mixed legacy receipts and Bank replay, with exact committed retry across restart', async () => fixture(async path => {
  await populateBasic(path);
  const db = raw(path), checked = reader(path), value = captureNewCreditCardCreate(card());
  try {
    const old = await history(db); await stage(db, value);
    assert.deepEqual(await commit(db, value), { status: 'committed', accountId: 'card' });
    const result = await history(db);
    assert.deepEqual(result.cardSnapshots.get('card'), value);
    assert.deepEqual(result.bankSnapshots, old.bankSnapshots);
    assert.deepEqual(result.lifecycleReceipts, old.lifecycleReceipts);
    assert.deepEqual(result.lifecycleSnapshots, old.lifecycleSnapshots);
    assert.deepEqual(result.modeOwners, old.modeOwners);
    assert.deepEqual(result.history.accounts.filter(a => a.id !== 'card'), old.history.accounts);
    assert.deepEqual(result.history.events.filter(e => e.entries.every(x => x.accountId !== 'card')), old.history.events);
    assert.deepEqual(result.receipts.filter(r => r.result_account_id !== 'card'), old.receipts);
    assert.deepEqual(result.projection.accounts.map(a => [a.accountId,a.balance.minorUnits]), [['bank',-1234],['card',-2567],['cash',10000]]);
    assert.equal((await slot(db))?.phase, 'committed');
    assert.equal((await slot(db))?.result_account_id, 'card');
    const before = await rows(db); await db.close();
    await assert.rejects(checked.initialize()); // ready read must not bypass acknowledgment
    assert.deepEqual(await commit(db, value), { status: 'committed', accountId: 'card' });
    assert.deepEqual(await rows(db), before);
    const different = captureNewCreditCardCreate({ ...card(), name: 'Different' });
    await assert.rejects(commit(db,different));
    assert.deepEqual(await rows(db), before);
    await clearCommittedFixture(db); await db.close();
    assert.deepEqual((await checked.readHistory()).cardSnapshots.get('card'), value);
  } finally { await db.close(); await checked.close(); }
}));

test('Explicit zero debt persists metadata and receipt without opening; four currencies stay separate', async () => fixture(async path => {
  const db = raw(path);
  try {
    for (const currency of ['INR','USD','EUR','GBP'] as const) {
      const value = captureNewCreditCardCreate(card(currency, currency === 'INR' ? '0' : '12.34', currency));
      await stage(db,value); await commit(db,value); await clearCommittedFixture(db);
    }
    const result = await history(db);
    assert.equal(result.cardSnapshots.size,4);
    assert.equal(result.history.events.length,3);
    assert.equal(result.cardSnapshots.get('INR')?.plan.opening,null);
    for (const row of result.projection.currencies) {
      assert.equal(row.balance.minorUnits,row.currency === 'INR' ? 0 : -1234);
      assert.equal(row.income.minorUnits,0); assert.equal(row.expense.minorUnits,0);
    }
  } finally { await db.close(); }
}));

test('Missing, different and noncanonical prepared slots never admit writes', async () => fixture(async path => {
  const db = raw(path), value = captureNewCreditCardCreate(card());
  try {
    const empty = await rows(db); await assert.rejects(commit(db,value)); assert.deepEqual(await rows(db),empty);
    await stage(db,value);
    const before = await rows(db);
    await assert.rejects(commit(db,captureNewCreditCardCreate(card('other'))));
    await assert.rejects(db.write(s => commitPreparedCreditCardInSession(s,value.json + ' ')));
    assert.deepEqual(await rows(db),before);
    await db.write(s => s.run("UPDATE pending_account_create SET canonical_payload='{}'", []));
    const corrupt = await rows(db);
    await assert.rejects(commit(db,value)); assert.deepEqual(await rows(db),corrupt);
  } finally { await db.close(); }
}));

test('Cash or Bank pending create and Bank lifecycle slots block Card commits', async () => fixture(async path => {
  await populateBasic(path);
  const db = raw(path), value = captureNewCreditCardCreate(card());
  try {
    for (const [kind,version] of [['cash',1],['bank',2]] as const) {
      await db.write(s => s.run("INSERT INTO pending_account_create VALUES (1,2,?,'other','{}',?,'{}','prepared',NULL)", [kind,version]));
      const before = await rows(db); await assert.rejects(commit(db,value)); assert.deepEqual(await rows(db),before);
      await db.write(s => s.run('DELETE FROM pending_account_create', [])); // fixture cleanup only
    }
    await db.write(s => s.run("INSERT INTO pending_bank_lifecycle VALUES (1,1,1,'pending','bank','bank','{}','prepared',NULL)", []));
    const before = await rows(db);
    await assert.rejects(commit(db,value)); await assert.rejects(stage(db,value));
    assert.deepEqual(await rows(db),before);
  } finally { await db.close(); }
}));

for (const collision of ['account','event','entry','create-ledger','create-receipt','opening-receipt','opening-lifecycle'] as const) {
  test('Atomic Card preflight rejects global collision: ' + collision, async () => fixture(async path => {
    await populateBasic(path);
    const db = raw(path); const original = card(); assert.ok(original.opening);
    const opening = { ...original.opening };
    let command: CreditCardCreateCommand = { ...original, opening };
    if (collision === 'account') command = { ...command, accountId: 'cash' };
    if (collision === 'event') opening.eventId = 'event:cash';
    if (collision === 'entry') opening.entryId = 'entry:bank';
    if (collision === 'create-ledger') command = { ...command, operationKey: 'opening:cash' };
    if (collision === 'create-receipt') command = { ...command, operationKey: 'create:bank' };
    if (collision === 'opening-receipt') opening.operationKey = 'create:cash';
    if (collision === 'opening-lifecycle') opening.operationKey = 'rename:bank';
    const value = captureNewCreditCardCreate(command);
    try {
      await stage(db,value); const before = await rows(db);
      await assert.rejects(commit(db,value)); assert.deepEqual(await rows(db),before);
      assert.equal((await slot(db))?.phase,'prepared');
    } finally { await db.close(); }
  }));
}

for (const failure of ['INSERT INTO accounts(', 'INSERT INTO credit_card_metadata(', 'INSERT INTO ledger_events(',
  'INSERT INTO ledger_entries(', 'INSERT INTO account_create_operations(', 'INSERT INTO credit_card_create_evidence(',
  'UPDATE pending_account_create SET phase='] as const) {
  test('Atomic rollback after statement ' + failure + ' preserves intent and exact retry', async () => fixture(async path => {
    await populateBasic(path);
    let armed = false, hit = false;
    const db = raw(path, { afterRun(sql) {
      if (armed && sql.startsWith(failure)) { hit = true; throw new Error('Synthetic interruption'); }
    } });
    const value = captureNewCreditCardCreate(card());
    try {
      await stage(db,value); const before = await rows(db);
      armed = true; await assert.rejects(commit(db,value)); armed = false;
      assert.ok(hit); assert.deepEqual(await rows(db),before); await db.close();
      assert.deepEqual(await rows(db),before);
      assert.deepEqual(await commit(db,value),{ status:'committed', accountId:'card' });
      const saved = await rows(db); await commit(db,value); assert.deepEqual(await rows(db),saved);
    } finally { await db.close(); }
  }));
}

test('Postflight rejects inconsistent materialized ledger and rolls back even after committed marker', async () => fixture(async path => {
  const db = raw(path,{ afterRun(sql, native) {
    if (sql.startsWith('UPDATE pending_account_create SET phase=')) native.exec("UPDATE ledger_entries SET minor_units=-1 WHERE account_id='card'");
  } });
  const value = captureNewCreditCardCreate(card());
  try {
    await stage(db,value); const before = await rows(db);
    await assert.rejects(commit(db,value)); assert.deepEqual(await rows(db),before);
    assert.equal((await slot(db))?.phase,'prepared');
  } finally { await db.close(); }
}));

test('Lost COMMIT response retires the uncertain manager; exact committed retry on new owner never duplicates evidence', async () => fixture(async path => {
  let armed = false, hit = false;
  const db = raw(path,{ afterExec(sql) {
    if (armed && sql === 'COMMIT') { hit = true; throw new Error('Synthetic lost commit response'); }
  } });
  const value = captureNewCreditCardCreate(card());
  const reopened = raw(path);
  try {
    await stage(db,value); armed = true;
    await assert.rejects(commit(db,value),code('rollback')); assert.ok(hit);
    await assert.rejects(db.initialize(),code('unusable'));
    assert.equal((await slot(reopened))?.phase,'committed');
    const before = await rows(reopened);
    assert.deepEqual(await commit(reopened,value),{ status:'committed',accountId:'card' });
    assert.deepEqual(await rows(reopened),before);
    assert.equal((await history(reopened)).history.events.length,1);
  } finally { await db.close(); await reopened.close(); }
}));

test('Serialized double commit of the same exact intent yields one account and one opening', async () => fixture(async path => {
  const db = raw(path), value = captureNewCreditCardCreate(card());
  try {
    await stage(db,value);
    const results = await Promise.all([commit(db,value),commit(db,value)]);
    assert.deepEqual(results,[{ status:'committed',accountId:'card' },{ status:'committed',accountId:'card' }]);
    const verified = await history(db);
    assert.equal(verified.history.accounts.length,1); assert.equal(verified.history.events.length,1); assert.equal(verified.receipts.length,1);
  } finally { await db.close(); }
}));

test('Retained synthetic v3 historical magnitude is not re-capped, but aggregate overflow fails before writes', async () => fixture(async path => {
  const db = raw(path);
  // Synthetic hypothetical older policy: this retained value is not eligible
  // for today's new admission. No production stage path exists in this test.
  const large = { ...card('large'), creditLimit:'90071992547409.91', confirmedOpeningDebt:'90071992547409.91' };
  assert.throws(() => captureNewCreditCardCreate(large));
  const first = captureCreditCardCreateSnapshot(large);
  const next = captureNewCreditCardCreate(card('next','0.01'));
  try {
    await stage(db,first); await commit(db,first); await clearCommittedFixture(db);
    await stage(db,next); const before = await rows(db);
    await assert.rejects(commit(db,next)); assert.deepEqual(await rows(db),before);
  } finally { await db.close(); }
}));

test('Exact schema gate rejects tampered V6 without attempting repair or commit', async () => fixture(async path => {
  const db = raw(path), value = captureNewCreditCardCreate(card());
  try {
    await stage(db,value);
    await db.write(s => s.run('DROP TRIGGER card_evidence_update', []));
    const before = await rows(db);
    await assert.rejects(commit(db,value),code('unsupported-schema'));
    assert.deepEqual(await rows(db),before);
  } finally { await db.close(); }
}));
