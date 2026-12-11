import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { createSharedV5AccountJournal, type SharedCreateCommand } from '../../src/data/accounts/shared-account-journal';
import { createGuardedCreditCardFixtureDatabase, createGuardedCreditCardHistoryReader,
  createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { CREDIT_CARD_MIGRATIONS } from '../../src/data/sqlite/credit-card-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { captureNewCreditCardCreate } from '../../src/domain/accounts/credit-card/create-codec';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import { projectCreditCardDebt } from '../../src/domain/accounts/credit-card/create-command';

const at = '2026-12-09T00:00:00.000Z';
const date = '2026-12-09';
function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    close: async () => { db.close(); } };
}
type Database = ReturnType<typeof createSqliteDatabase>;
const raw = (path: string) => createSqliteDatabase(async () => driver(path), CREDIT_CARD_MIGRATIONS);
const reader = (path: string) => createGuardedCreditCardHistoryReader(async () => driver(path));
async function fixture(work: (path: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-card-v6-evidence-'));
  try { await work(join(dir, 'synthetic.db')); } finally { rmSync(dir, { recursive: true, force: true }); }
}
const bank: SharedCreateCommand = { kind: 'bank', accountId: 'bank', name: 'Bank', currency: 'INR',
  openingAmount: '-12.34', effectiveDate: date, operationKey: 'create:bank',
  opening: { eventId: 'event:bank', entryId: 'entry:bank', operationKey: 'opening:bank', recordedAt: at },
  paymentModes: [{ id: 'bank:upi', name: 'Daily', kind: 'upi' }] };
const cash: SharedCreateCommand = { kind: 'cash', accountId: 'cash', name: 'Cash', currency: 'INR',
  openingAmount: '100', effectiveDate: date, operationKey: 'create:cash',
  opening: { eventId: 'event:cash', entryId: 'entry:cash', operationKey: 'opening:cash', recordedAt: at } };
function card(id = 'card', debt = '25.67', currency: CreditCardCreateCommand['currency'] = 'INR'): CreditCardCreateCommand {
  return { kind: 'credit-card', accountId: id, name: id, currency, creditLimit: '1000',
    availableLimit: { amount: '900', observedAt: at, source: 'manual-confirmed' }, billingDay: 31, dueDay: 15,
    confirmedOpeningDebt: debt, effectiveDate: date, operationKey: 'create:' + id,
    opening: debt === '0' ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } };
}
async function populateBasic(path: string) {
  const prior = createGuardedSharedV5AccountDatabase(async () => driver(path));
  try {
    const creates = createSharedV5AccountJournal(prior);
    for (const command of [bank, cash]) {
      await creates.stage(command); await creates.commit(command); await creates.list(); await creates.acknowledge(command);
    }
    const lifecycle = createBankLifecycleJournal(prior);
    const rename = { kind: 'bank.rename', accountId: 'bank', operationKey: 'rename:bank', expectedRevision: 0, name: 'Renamed' } as const;
    await lifecycle.stage(rename); await lifecycle.commit(rename); await creates.list(); await lifecycle.acknowledge(rename);
  } finally { await prior.close(); }
  const migration = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await migration.initialize(); } finally { await migration.close(); }
}
type Defect = 'metadata' | 'credit-limit' | 'availability' | 'observed-at' | 'billing-day' | 'due-day' |
  'receipt' | 'evidence' | 'payload' | 'command-json' | 'opening' | 'opening-amount' | 'opening-date' | 'account-name' | 'archive';
/** Test-only raw synthetic row assembly, NOT a Card writer or recovery path.
 * Defects deliberately create SQL-valid but unverified committed snapshots. */
async function seedCard(db: Database, command = card(), defect?: Defect) {
  const captured = captureNewCreditCardCreate(command);
  const { plan, json, canonicalPayload } = captured;
  const { account, metadata, opening } = plan;
  const payload = defect === 'payload' ? canonicalPayload + ' ' : canonicalPayload;
  const commandJson = defect === 'command-json' ? json + ' ' : json;
  await db.write(async s => {
    await s.run("INSERT INTO pending_account_create VALUES (1,3,'credit-card',?, ?,3,?,'prepared',NULL)",
      [plan.operationKey, commandJson, payload]);
    await s.run('INSERT INTO accounts VALUES (?,?,?,?,?)',
      [account.id, defect === 'account-name' ? 'Changed' : account.name, account.type, account.currency, 'active']);
    if (defect !== 'metadata') await s.run('INSERT INTO credit_card_metadata VALUES (?,?,?,?,?,?,?,?,?)',
      [account.id, 'credit-card', account.currency,
        metadata.creditLimit.minorUnits + (defect === 'credit-limit' ? 1 : 0),
        metadata.availableLimit.amount.minorUnits - (defect === 'availability' ? 1 : 0),
        defect === 'observed-at' ? '2026-12-08T00:00:00.000Z' : metadata.availableLimit.observedAt,
        metadata.availableLimit.source, defect === 'billing-day' ? 30 : metadata.billingDay,
        defect === 'due-day' ? 16 : metadata.dueDay]);
    if (opening && defect !== 'opening') {
      const h = opening.header, e = opening.entries[0];
      await s.run('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
        [h.id, h.kind, defect === 'opening-date' ? '2026-12-08' : h.effectiveDate, h.recordedAt, h.operationKey]);
      await s.run('INSERT INTO ledger_entries VALUES (?,?,?,?,?)',
        [e.id, e.eventId, e.accountId, e.money.currency, e.money.minorUnits + (defect === 'opening-amount' ? 1 : 0)]);
    }
    if (defect !== 'metadata' && defect !== 'receipt') {
      await s.run('INSERT INTO account_create_operations VALUES (?,?,?,?)', [plan.operationKey, 3, payload, account.id]);
      if (defect !== 'evidence') await s.run('INSERT INTO credit_card_create_evidence VALUES (?,?)', [plan.operationKey, commandJson]);
    }
    if (defect === 'archive') await s.run("UPDATE accounts SET status='archived' WHERE id=?", [account.id]);
    await s.run("UPDATE pending_account_create SET phase='committed', result_account_id=? WHERE slot_id=1", [account.id]);
    await s.run('DELETE FROM pending_account_create WHERE slot_id=1', []);
  });
  return captured;
}
const tables = ['accounts','ledger_events','ledger_entries','account_create_operations','bank_create_evidence','bank_payment_modes',
  'bank_lifecycle_operations','bank_mode_identities','credit_card_metadata','credit_card_create_evidence','pending_account_create','pending_bank_lifecycle'];
const rows = (db: Database) => db.read(s => Promise.all(tables.map(t => s.all('SELECT * FROM ' + t + ' ORDER BY 1', []))));

test('Guarded V6 reader verifies mixed saved rows, original Card evidence, signed balances and Bank replay across restart', async () => fixture(async path => {
  await populateBasic(path);
  const db = raw(path), verified = reader(path);
  try {
    const first = await seedCard(db);
    const zero = await seedCard(db, card('zero', '0'));
    const other = await seedCard(db, card('usd', '5', 'USD'));
    const before = await rows(db); await db.close();
    const result = await verified.readHistory();
    assert.equal(result.history.accounts.length, 5);
    assert.equal(result.history.events.length, 4);
    assert.deepEqual(result.cardSnapshots.get('card'), first);
    assert.deepEqual(result.cardSnapshots.get('zero'), zero);
    assert.deepEqual(result.cardSnapshots.get('usd'), other);
    assert.equal(result.bankSnapshots.get('bank')?.command.name, 'Bank');
    assert.equal(result.lifecycleSnapshots.get('bank')?.account.name, 'Renamed');
    assert.equal(result.lifecycleSnapshots.get('bank')?.revision, 1);
    assert.equal(result.modeOwners.get('bank:upi'), 'bank');
    assert.equal(result.lifecycleReceipts.size, 1);
    assert.deepEqual(result.projection.accounts.map(a => [a.accountId, a.balance.minorUnits]),
      [['bank',-1234],['card',-2567],['cash',10000],['usd',-500],['zero',0]]);
    assert.deepEqual(result.projection.currencies.map(c => [c.currency,c.balance.minorUnits,c.income.minorUnits,c.expense.minorUnits]),
      [['INR',6199,0,0],['USD',-500,0,0]]);
    const debt = result.projection.accounts.find(a => a.accountId === 'card');
    assert.deepEqual(projectCreditCardDebt(debt?.balance), { outstanding: { currency: 'INR', minorUnits: 2567 }, balancePayable: null });
    for (const key of ['create:bank','opening:bank','rename:bank','create:cash','create:card','opening:card','create:zero']) assert.ok(result.reservedKeys.has(key));
    assert.equal(Object.hasOwn(verified, 'write'), false);
    await verified.close();
    assert.deepEqual(await verified.readHistory(), result);
    await verified.close();
    assert.deepEqual(await rows(db), before);
  } finally { await db.close(); await verified.close(); }
}));

test('Migrated basic-only V6 remains readable without fabricating cards', async () => fixture(async path => {
  await populateBasic(path);
  const verified = reader(path);
  try {
    const result = await verified.readHistory();
    assert.equal(result.cardSnapshots.size, 0);
    assert.equal(result.history.accounts.length, 2);
    assert.equal(result.lifecycleSnapshots.get('bank')?.revision, 1);
  } finally { await verified.close(); }
}));

for (const defect of ['metadata','credit-limit','availability','observed-at','billing-day','due-day','receipt','evidence',
  'payload','command-json','opening','opening-amount','opening-date','account-name','archive'] as const) {
  test('V6 rejects inconsistent Card ' + defect + ' without repairing or discarding any record', async () => fixture(async path => {
    const db = raw(path), verified = reader(path);
    try {
      await seedCard(db, card(), defect);
      const before = await rows(db); await db.close();
      await assert.rejects(verified.readHistory());
      assert.deepEqual(await rows(db), before);
    } finally { await db.close(); await verified.close(); }
  }));
}

test('V6 rejects unexpected card movement and unsupported special type rather than filtering them', async () => fixture(async path => {
  const db = raw(path), verified = reader(path);
  try {
    await seedCard(db);
    await db.write(async s => {
      await s.run("INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES ('charge','expense',?,?,'charge:key')", [date,at]);
      await s.run("INSERT INTO ledger_entries VALUES ('charge-entry','charge','card','INR',-1)", []);
    });
    await db.close(); await assert.rejects(verified.initialize());
    await db.write(async s => {
      await s.run("DELETE FROM ledger_entries WHERE id='charge-entry'", []);
      await s.run("DELETE FROM ledger_events WHERE id='charge'", []);
      await s.run("INSERT INTO accounts VALUES ('wallet','Wallet','wallet','INR','active')", []);
    });
    await db.close(); await assert.rejects(verified.readHistory());
  } finally { await db.close(); await verified.close(); }
}));

for (const collision of ['card-create-basic-opening','card-opening-basic-create'] as const) {
  test('V6 rejects cross-account operation-key collision ' + collision, async () => fixture(async path => {
    await populateBasic(path);
    const db = raw(path), verified = reader(path);
    try {
      const command = card();
      assert.ok(command.opening);
      await seedCard(db, collision === 'card-create-basic-opening' ? { ...command, operationKey: 'opening:bank' } :
        { ...command, opening: { ...command.opening, operationKey: 'create:cash' } });
      const before = await rows(db); await db.close();
      await assert.rejects(verified.readHistory());
      assert.deepEqual(await rows(db), before);
    } finally { await db.close(); await verified.close(); }
  }));
}

for (const slot of ['create','lifecycle'] as const) {
  test('Guarded V6 reader refuses occupied ' + slot + ' slot without automatic recovery', async () => fixture(async path => {
    await populateBasic(path);
    const db = raw(path), verified = reader(path);
    try {
      await seedCard(db);
      if (slot === 'create') await db.write(s => s.run(
        "INSERT INTO pending_account_create VALUES (1,3,'credit-card','pending','{}',3,'{}','prepared',NULL)", []));
      else await db.write(s => s.run("INSERT INTO pending_bank_lifecycle VALUES (1,1,1,'pending','bank','bank','{}','prepared',NULL)", []));
      const before = await rows(db); await db.close();
      await assert.rejects(verified.initialize());
      assert.deepEqual(await rows(db), before);
    } finally { await db.close(); await verified.close(); }
  }));
}

test('Guarded V6 reader never upgrades V5 and checks exact schema on every coherent read', async () => fixture(async path => {
  const old = createGuardedSharedV5AccountDatabase(async () => driver(path)), verified = reader(path);
  try {
    await old.initialize(); await old.close();
    await assert.rejects(verified.initialize());
    await old.initialize(); await old.close();
    const migration = createGuardedCreditCardFixtureDatabase(async () => driver(path));
    try { await migration.initialize(); } finally { await migration.close(); }
    assert.deepEqual((await verified.readHistory()).history.accounts, []);
    const db = new DatabaseSync(path);
    try { db.exec('DROP TRIGGER card_evidence_update'); } finally { db.close(); }
    await assert.rejects(verified.readHistory());
    await verified.close();
    const retained = new DatabaseSync(path);
    try {
      assert.equal(retained.prepare('PRAGMA user_version').get()?.user_version, 6);
      assert.equal(retained.prepare("SELECT name FROM sqlite_schema WHERE name='card_evidence_update'").get(), undefined);
    } finally { retained.close(); }
  } finally { await old.close(); await verified.close(); }
}));
