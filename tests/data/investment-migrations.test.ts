import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase,
  createGuardedWalletFixtureDatabase, createGuardedLoanFixtureDatabase, createGuardedInvestmentFixtureDatabase, verifyInvestmentV10Schema } from '../../src/data/sqlite/account-upgrade';
import { LOAN_MIGRATIONS } from '../../src/data/sqlite/loan-migrations';
import { INVESTMENT_MIGRATIONS } from '../../src/data/sqlite/investment-migrations';
import { loadVerifiedV9SharedHistory } from '../../src/data/accounts/shared-storage-evidence';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV9AccountOwner,
  type SharedV9CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import type { CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import type { WalletCreateCommand } from '../../src/domain/accounts/wallet/create-codec';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening } from '../../src/domain/accounts/loan/basic-opening';
import { captureNewBasicLoanCreate } from '../../src/domain/accounts/loan/create-codec';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION, prepareBasicInvestmentOpening } from '../../src/domain/accounts/investment/basic-opening';
import { captureNewBasicInvestmentCreate, type BasicInvestmentCreateSnapshot } from '../../src/domain/accounts/investment/create-codec';
import { validateAccount } from '../../src/domain/accounts/account';
import { validateLedgerEvent } from '../../src/domain/ledger/ledger-validation';
import { loadLedgerRecordCandidates } from '../../src/data/accounts/basic-history';
import { loadVerifiedInvestmentCreationEvidence } from '../../src/data/accounts/investment-storage-evidence';
import type { AccountCreateReceipt } from '../../src/data/accounts/cash-storage-evidence';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
function driver(path: string, afterExec?: (sql: string) => void): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
    close: async () => { db.close(); } };
}
const owner = (path: string) => createIsolatedSharedV9AccountOwner(async () => driver(path));
const foundation = (path: string, fault?: (sql: string) => void) => createGuardedInvestmentFixtureDatabase(async () => driver(path, fault));
const code = (expected: string) => (error: unknown) => error instanceof SqliteFoundationError && error.code === expected;
type Owner = ReturnType<typeof owner>;

async function migrateV8(path: string) {
  const db = createGuardedWalletFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV9(path: string) {
  const db = createGuardedLoanFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV10(path: string) {
  const db = foundation(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function fixture(work: (path: string) => Promise<void>, freshV9 = true) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-investment-v10-'));
  try { const path = join(dir, 'synthetic.db'); if (freshV9) await migrateV9(path); await work(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const oldTables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations',
  'bank_payment_modes', 'bank_create_evidence', 'bank_lifecycle_operations', 'bank_mode_identities',
  'credit_card_metadata', 'credit_card_create_evidence', 'credit_card_outstanding_metadata',
  'credit_card_outstanding_create_evidence', 'wallet_create_evidence', 'loan_create_evidence', 'pending_account_create', 'pending_bank_lifecycle'];
function rows(path: string, tables: readonly string[] = oldTables) {
  const db = new DatabaseSync(path);
  try { return tables.map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all()); }
  finally { db.close(); }
}
function schema(path: string) {
  const db = new DatabaseSync(path);
  try { return { version: db.prepare('PRAGMA user_version').get()?.user_version,
    objects: db.prepare("SELECT name,type,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' ORDER BY name").all() }; }
  finally { db.close(); }
}
function raw(path: string, work: (db: DatabaseSync) => void) {
  const db = new DatabaseSync(path);
  try { db.exec('PRAGMA foreign_keys=ON'); work(db); } finally { db.close(); }
}
const common = (id: string, amount: string) => ({ accountId: id, name: id, currency: 'INR' as const,
  effectiveDate: date, operationKey: 'create:' + id, opening: amount === '0' ? null :
    { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } });
const cash = (): CashCreateCommand => ({ ...common('cash', '100'), kind: 'cash', openingAmount: '100' });
const bank = (): BankCreateCommand => ({ ...common('bank', '-12.34'), kind: 'bank', openingAmount: '-12.34',
  paymentModes: [{ id: 'bank:upi', kind: 'upi', name: 'Daily' }] });
const card = (): CreditCardOutstandingCreateCommand => ({ ...common('card', '7500'), kind: 'credit-card',
  payloadVersion: 4, creditLimit: '50000', outstandingAmount: '7500', billingDay: 1, dueDay: 15 });
const legacy = (): CreditCardCreateCommand => ({ ...common('legacy', '25.67'), kind: 'credit-card', creditLimit: '1000',
  availableLimit: { amount: '900', observedAt: at, source: 'manual-confirmed' },
  confirmedOpeningDebt: '25.67', billingDay: 31, dueDay: 15 });
const wallet = (id = 'wallet', amount = '25.67'): WalletCreateCommand => ({ ...common(id, amount), kind: 'wallet',
  payloadVersion: 5, openingAmount: amount });
const rename: BankLifecycleCommand = { kind: 'bank.rename', accountId: 'bank', expectedRevision: 0,
  operationKey: 'rename:bank', name: 'Renamed' };
async function save(journal: Owner, command: SharedV9CreateCommand) {
  assert.equal((await journal.stage(command)).status, 'prepared');
  assert.equal((await journal.commit(command)).status, 'committed');
  await journal.list(); await journal.acknowledge(command);
}
async function populate(path: string) {
  const journal = owner(path);
  try {
    for (const command of [cash(), bank(), card(), wallet(), wallet('zero', '0'), loan().command]) await save(journal, command);
    await journal.bankLifecycle.stage(rename); await journal.bankLifecycle.commit(rename);
    await journal.list(); await journal.bankLifecycle.acknowledge(rename);
  } finally { await journal.close(); }
}
function loan() {
  const terms = { name: 'Synthetic Loan', currency: 'INR', principal: '100000', emiAmount: '5000',
    fees: '1000', otherCharges: '500', interestRate: '12', startDate: '2025-12-09', firstEmiDate: '2026-01-09' };
  const model = BASIC_LOAN_CALCULATION_MODEL;
  const preview = prepareBasicLoanOpening({ model, terms, asOf: date });
  assert.equal(preview.status, 'confirmation-required');
  return captureNewBasicLoanCreate({ ...terms, kind: 'loan', payloadVersion: 6, accountId: 'loan', model,
    effectiveDate: date, confirmation: { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:loan', opening: { eventId: 'event:loan', entryId: 'entry:loan', operationKey: 'opening:loan', recordedAt: at } });
}


function investment(id = 'investment', amount = '100000.25', tenure = '36') {
  const terms = { name: id, currency: 'INR', amount, startDate: '2025-12-09', tenure };
  const model = BASIC_INVESTMENT_OPENING_MODEL;
  const preview = prepareBasicInvestmentOpening({ model, terms, asOf: date });
  assert.equal(preview.status, 'confirmation-required');
  return captureNewBasicInvestmentCreate({ ...terms, kind: 'investment', payloadVersion: 7, accountId: id, model,
    effectiveDate: date, confirmation: { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:' + id, opening: amount === '0' ? null : { eventId: 'event:' + id,
      entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } });
}
test('Fresh isolated V10 preserves exact V1-V9 migrations and reopens with no write or Investment owner API', async () => fixture(async path => {
  assert.deepEqual(INVESTMENT_MIGRATIONS.slice(0, 9), LOAN_MIGRATIONS);
  assert.equal(INVESTMENT_MIGRATIONS.length, 10);
  await migrateV10(path);
  const initial = schema(path); assert.equal(initial.version, 10);
  assert.ok(rows(path, [...oldTables, 'investment_create_evidence']).every(table => table.length === 0));
  const db = foundation(path);
  try {
    assert.deepEqual(Object.keys(db).sort(), ['close', 'initialize', 'readPriorHistory']);
    assert.deepEqual((await db.readPriorHistory()).history.accounts, []);
    assert.deepEqual(schema(path), initial);
  } finally { await db.close(); }
  const old = owner(path);
  try { await assert.rejects(old.initialize(), code('unsupported-schema')); } finally { await old.close(); }
  assert.deepEqual(schema(path), initial);
}, false));

test('Populated V9 migration preserves all retained rows, both Card formats, balances and old schema objects', async () => fixture(async path => {
  const v6 = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await v6.initialize(); } finally { await v6.close(); }
  const old = createIsolatedSharedV6AccountOwner(async () => driver(path));
  try { const command = legacy(); await old.stage(command); await old.commit(command); await old.list(); await old.acknowledge(command); }
  finally { await old.close(); }
  const v7 = createGuardedOutstandingCardFixtureDatabase(async () => driver(path));
  try { await v7.initialize(); } finally { await v7.close(); }
  await migrateV8(path); await migrateV9(path); await populate(path);
  const before = rows(path), prior = schema(path), priorDb = createSqliteDatabase(async () => driver(path), LOAN_MIGRATIONS);
  let verified: Awaited<ReturnType<typeof loadVerifiedV9SharedHistory>>;
  try { verified = await priorDb.write(loadVerifiedV9SharedHistory); } finally { await priorDb.close(); }
  const db = foundation(path);
  try {
    await db.initialize();
    assert.deepEqual(rows(path), before);
    const after = schema(path);
    assert.equal(after.version, 10);
    for (const object of prior.objects) {
      const found = after.objects.find(row => row.name === object.name);
      assert.ok(found);
      if (object.name !== 'pending_account_create') assert.deepEqual(found, object);
    }
    assert.equal(prior.objects.filter(row => row.type === 'trigger' && String(row.sql).includes('pending_account_create')).length, 23);
    assert.equal(rows(path, ['investment_create_evidence'])[0].length, 0);
    const result = await db.readPriorHistory();
    assert.deepEqual(result, verified);
    assert.equal(result.history.accounts.length, 7);
    assert.equal(result.walletSnapshots.size, 2);
    assert.equal(result.loanSnapshots.size, 1);
    assert.equal(result.cardSnapshots.size, 1);
    assert.equal(result.outstandingCardSnapshots.size, 1);
    assert.equal(result.lifecycleSnapshots.get('bank')?.account.name, 'Renamed');
  } finally { await db.close(); }
}, false));

for (const lane of ['create', 'lifecycle'] as const) for (const phase of ['prepared', 'committed'] as const) {
  test('V10 refuses V9 ' + lane + ' ' + phase + ' without altering recovery, including raw DDL guard', async () => fixture(async path => {
    const current = owner(path), command = loan().command;
    try {
      if (lane === 'create') { await current.stage(command); if (phase === 'committed') await current.commit(command); }
      else { await save(current, bank()); await current.bankLifecycle.stage(rename); if (phase === 'committed') await current.bankLifecycle.commit(rename); }
      await current.close();
      const before = rows(path), prior = schema(path);
      await assert.rejects(migrateV10(path), code('migration-pending'));
      const unsafe = createSqliteDatabase(async () => driver(path), INVESTMENT_MIGRATIONS);
      try { await assert.rejects(unsafe.initialize()); } finally { await unsafe.close(); }
      assert.deepEqual(rows(path), before); assert.deepEqual(schema(path), prior);
      if (lane === 'create') {
        assert.equal((await current.inspect()).create.status, phase);
        if (phase === 'prepared') await current.cancel(command);
        else { await current.list(); await current.acknowledge(command); }
      } else {
        assert.equal((await current.inspect()).bankLifecycle.status, phase);
        if (phase === 'prepared') await current.bankLifecycle.cancel(rename);
        else { await current.list(); await current.bankLifecycle.acknowledge(rename); }
      }
      await current.close();
      const resolved = rows(path);
      await migrateV10(path);
      assert.deepEqual(rows(path), resolved);
    } finally { await current.close(); }
  }));
}

for (const point of ['ddl', 'version'] as const) {
  test('V10 rollback after ' + point + ' restores exact V9 schema and financial records', async () => fixture(async path => {
    await populate(path);
    const before = rows(path), prior = schema(path);
    let fired = false;
    const db = foundation(path, sql => {
      if ((point === 'ddl' && sql.includes('CREATE TABLE investment_create_evidence')) ||
          (point === 'version' && sql === 'PRAGMA user_version = 10')) {
        fired = true; throw Error('Synthetic migration fault');
      }
    });
    try { await assert.rejects(db.initialize(), code('transaction')); assert.equal(fired, true); }
    finally { await db.close(); }
    assert.deepEqual(rows(path), before); assert.deepEqual(schema(path), prior);
    await migrateV10(path); assert.deepEqual(rows(path), before);
  }));
}

for (const corruption of ['schema', 'history'] as const) {
  test('V10 migration refuses V9 ' + corruption + ' corruption without repair', async () => fixture(async path => {
    const journal = owner(path);
    try { await save(journal, loan().command); } finally { await journal.close(); }
    raw(path, db => {
      if (corruption === 'schema') db.exec('CREATE INDEX unexpected_prior_index ON accounts(name)');
      else db.exec("UPDATE ledger_entries SET minor_units=-1 WHERE account_id='loan'");
    });
    const before = rows(path), prior = schema(path);
    await assert.rejects(migrateV10(path));
    assert.deepEqual(schema(path), prior); assert.deepEqual(rows(path), before);
  }));
}

test('V10 foundation rejects a skipped V8 version and a nonempty version-zero database', async () => fixture(async path => {
  const v8 = createGuardedWalletFixtureDatabase(async () => driver(path));
  try { await v8.initialize(); } finally { await v8.close(); }
  const prior = schema(path); assert.equal(prior.version, 8);
  await assert.rejects(migrateV10(path), code('unsupported-schema'));
  assert.deepEqual(schema(path), prior);
  await fixture(async emptyPath => {
    raw(emptyPath, db => db.exec('CREATE TABLE foreign_data (id INTEGER)'));
    const initial = schema(emptyPath);
    await assert.rejects(migrateV10(emptyPath), code('unsupported-schema'));
    assert.deepEqual(schema(emptyPath), initial);
  }, false);
}, false));

test('Exact V10 reopen and coherent prior history read refuse unexpected schema objects', async () => fixture(async path => {
  await migrateV10(path);
  const db = foundation(path);
  try {
    await db.initialize();
    raw(path, connection => connection.exec('CREATE INDEX unexpected_investment_index ON accounts(name)'));
    const before = schema(path);
    await assert.rejects(db.readPriorHistory(), code('unsupported-schema'));
    await db.close();
    await assert.rejects(db.initialize(), code('unsupported-schema'));
    assert.deepEqual(schema(path), before);
  } finally { await db.close(); }
}));


function seedInvestment(db: DatabaseSync, snapshot: BasicInvestmentCreateSnapshot) {
  const { command, plan } = snapshot, { account, opening } = plan;
  db.prepare("INSERT INTO pending_account_create VALUES (1,7,'investment',?,?,7,?,'prepared',NULL)")
    .run(command.operationKey, snapshot.json, snapshot.canonicalPayload);
  db.prepare('INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)')
    .run(account.id, account.name, account.type, account.currency, account.status);
  if (opening) {
    const h = opening.header;
    db.prepare('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)')
      .run(h.id, h.kind, h.effectiveDate, h.recordedAt, h.operationKey);
    for (const entry of opening.entries) db.prepare('INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)')
      .run(entry.id, entry.eventId, entry.accountId, entry.money.currency, entry.money.minorUnits);
  }
  db.prepare('INSERT INTO account_create_operations VALUES (?,?,?,?)')
    .run(command.operationKey, 7, snapshot.canonicalPayload, account.id);
  db.prepare('INSERT INTO investment_create_evidence VALUES (?,?)').run(command.operationKey, snapshot.json);
  db.prepare("UPDATE pending_account_create SET phase='committed',result_account_id=?").run(account.id);
  db.exec('DELETE FROM pending_account_create');
}

test('Investment v7 SQL guards bind singleton, receipt and immutable evidence; no financial writer is exposed', async () => fixture(async path => {
  await migrateV10(path);
  const snapshot = investment(), { command, plan } = snapshot;
  assert.ok(plan.opening);
  raw(path, db => {
    for (const sql of [
      "INSERT INTO pending_account_create VALUES (1,6,'investment','wrong','{}',7,'{}','prepared',NULL)",
      "INSERT INTO pending_account_create VALUES (1,7,'loan','wrong','{}',7,'{}','prepared',NULL)",
      "INSERT INTO pending_account_create VALUES (1,7,'investment','wrong','{}',6,'{}','prepared',NULL)",
      "INSERT INTO pending_account_create VALUES (1,7,'investment','wrong','{}',7,'{}','committed','missing')",
    ]) assert.throws(() => db.exec(sql));
    db.prepare("INSERT INTO pending_account_create VALUES (1,7,'investment',?,?,7,?,'prepared',NULL)")
      .run(command.operationKey, snapshot.json, snapshot.canonicalPayload);
    for (const sql of [
      "INSERT OR REPLACE INTO pending_account_create VALUES (1,2,'cash','other','{}',1,'{}','prepared',NULL)",
      "UPDATE pending_account_create SET command_json='{}'",
      "UPDATE pending_account_create SET phase='committed',result_account_id='investment'",
      "UPDATE pending_account_create SET account_kind='loan',journal_version=6,payload_version=6",
    ]) assert.throws(() => db.exec(sql));
  });
  const prior = rows(path, [...oldTables, 'investment_create_evidence']);
  await assert.rejects(migrateV10(path), code('migration-pending'));
  assert.deepEqual(rows(path, [...oldTables, 'investment_create_evidence']), prior);
  // Synthetic SQL tests constraints only, not a transaction owner or financial Save.
  raw(path, db => {
    const account = plan.account, event = plan.opening!;
    db.prepare('INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)')
      .run(account.id, account.name, account.type, account.currency, account.status);
    db.prepare('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)')
      .run(event.header.id, event.header.kind, event.header.effectiveDate, event.header.recordedAt, event.header.operationKey);
    const entry = event.entries[0];
    db.prepare('INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)')
      .run(entry.id, entry.eventId, entry.accountId, entry.money.currency, entry.money.minorUnits);
    assert.throws(() => db.prepare('INSERT INTO account_create_operations VALUES (?,?,?,?)')
      .run(command.operationKey, 1, snapshot.canonicalPayload, account.id));
    assert.throws(() => db.prepare('INSERT INTO account_create_operations VALUES (?,?,?,?)')
      .run('other', 7, snapshot.canonicalPayload, account.id));
    db.prepare('INSERT INTO account_create_operations VALUES (?,?,?,?)')
      .run(command.operationKey, 7, snapshot.canonicalPayload, account.id);
    assert.throws(() => db.exec("UPDATE pending_account_create SET phase='committed',result_account_id='investment'"));
    assert.throws(() => db.exec('DELETE FROM pending_account_create'));
    assert.throws(() => db.prepare('INSERT INTO investment_create_evidence VALUES (?,?)').run(command.operationKey, '{}'));
    db.prepare('INSERT INTO investment_create_evidence VALUES (?,?)').run(command.operationKey, snapshot.json);
    db.exec("UPDATE pending_account_create SET phase='committed',result_account_id='investment'");
    db.exec('DELETE FROM pending_account_create');
    for (const sql of [
      "UPDATE investment_create_evidence SET command_json='{}'",
      'DELETE FROM investment_create_evidence',
      "INSERT OR REPLACE INTO investment_create_evidence VALUES ('create:investment','{}')",
      "UPDATE account_create_operations SET payload_version=1 WHERE result_account_id='investment'",
      "DELETE FROM account_create_operations WHERE result_account_id='investment'",
      "INSERT OR REPLACE INTO account_create_operations VALUES ('create:investment',1,'{}','investment')",
      "INSERT INTO pending_account_create VALUES (1,7,'investment','create:investment','{}',7,'{}','prepared',NULL)",
    ]) assert.throws(() => db.exec(sql));
  });
  const final = rows(path, [...oldTables, 'investment_create_evidence']), finalSchema = schema(path);
  await assert.rejects(migrateV10(path));
  assert.deepEqual(rows(path, [...oldTables, 'investment_create_evidence']), final);
  assert.deepEqual(schema(path), finalSchema);
}));

// Direct scoped-reader test harness, not a production owner. Check actual
// schema and decode every account/event; C7e still owns mixed projection,
// global identities, pending-slot admission and atomic write/recovery.
async function readInvestment(path: string) {
  const db = createSqliteDatabase(async () => driver(path), INVESTMENT_MIGRATIONS);
  try {
    return await db.write(async session => {
      await verifyInvestmentV10Schema(session);
      const candidates = await loadLedgerRecordCandidates(session);
      const accounts = candidates.accounts.map(validateAccount);
      const events = candidates.events.map(event => validateLedgerEvent(event.header, event.entries, accounts));
      const receipts = await session.all<AccountCreateReceipt>('SELECT operation_key,payload_version,canonical_payload,result_account_id FROM account_create_operations', []);
      return loadVerifiedInvestmentCreationEvidence(session, accounts, events, receipts);
    });
  } finally { await db.close(); }
}

test('Scoped Investment evidence reader reconstructs exact positive and zero openings with prior verified groups', async () => fixture(async path => {
  await populate(path);
  await migrateV10(path);
  const positive = investment(), zero = investment('investment-zero', '0', '');
  raw(path, db => { seedInvestment(db, positive); seedInvestment(db, zero); });
  const initial = rows(path, [...oldTables, 'investment_create_evidence']);
  const snapshots = await readInvestment(path);
  assert.deepEqual(snapshots.get(positive.command.accountId), positive);
  assert.deepEqual(snapshots.get(zero.command.accountId), zero);
  assert.equal(snapshots.size, 2);
  assert.deepEqual(rows(path, [...oldTables, 'investment_create_evidence']), initial);
  await assert.rejects(migrateV10(path)); // migration-only owner still rejects Investment
}));

for (const corruption of ['opening-amount', 'extra-movement', 'unattested-account'] as const) {
  test('Scoped Investment evidence refuses ' + corruption + ' without repair', async () => fixture(async path => {
    await migrateV10(path);
    const snapshot = investment();
    raw(path, db => {
      seedInvestment(db, snapshot);
      if (corruption === 'opening-amount') db.exec("UPDATE ledger_entries SET minor_units=1 WHERE account_id='investment'");
      else if (corruption === 'extra-movement') {
        db.prepare('INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)')
          .run('extra', 'income', date, at, 'extra-key');
        db.prepare('INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)')
          .run('extra-entry', 'extra', 'investment', 'INR', 1);
      } else db.exec("INSERT INTO accounts(id,name,type,currency,status) VALUES ('orphan','orphan','investment','INR','active')");
    });
    const before = rows(path, [...oldTables, 'investment_create_evidence']), prior = schema(path);
    await assert.rejects(readInvestment(path));
    assert.deepEqual(rows(path, [...oldTables, 'investment_create_evidence']), before);
    assert.deepEqual(schema(path), prior);
  }));
}
