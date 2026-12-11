import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase,
  createGuardedWalletFixtureDatabase, createGuardedLoanFixtureDatabase, createGuardedInvestmentFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV9AccountOwner, createIsolatedSharedV10AccountOwner,
  type SharedV10CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import type { CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import type { WalletCreateCommand } from '../../src/domain/accounts/wallet/create-codec';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening } from '../../src/domain/accounts/loan/basic-opening';
import { captureNewBasicLoanCreate, type BasicLoanCreateCommand } from '../../src/domain/accounts/loan/create-codec';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION, prepareBasicInvestmentOpening } from '../../src/domain/accounts/investment/basic-opening';
import { captureNewBasicInvestmentCreate, captureBasicInvestmentCreateSnapshot, type BasicInvestmentCreateCommand } from '../../src/domain/accounts/investment/create-codec';
import { captureRetainedInvestmentEnteredTerms } from '../../src/domain/accounts/investment/entered-terms';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
type Faults = { afterExec?: (sql: string) => void; afterRun?: (sql: string) => void };
function driver(path: string, faults: Faults = {}): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); faults.afterExec?.(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => { const changes = Number(db.prepare(sql).run(...params).changes); faults.afterRun?.(sql); return { changes }; },
    close: async () => { db.close(); } };
}
const priorOwner = (path: string) => createIsolatedSharedV9AccountOwner(async () => driver(path));
const owner = (path: string, faults: Faults = {}) => createIsolatedSharedV10AccountOwner(async () => driver(path, faults));
const loanFoundation = (path: string) => createGuardedLoanFixtureDatabase(async () => driver(path));
const investmentFoundation = (path: string) => createGuardedInvestmentFixtureDatabase(async () => driver(path));
type Owner = ReturnType<typeof owner>;

async function migrateV8(path: string) {
  const db = createGuardedWalletFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV9(path: string) {
  const db = loanFoundation(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV10(path: string) {
  const db = investmentFoundation(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function fixture(work: (path: string) => Promise<void>, freshV10 = true) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-investment-v10-'));
  try { const path = join(dir, 'synthetic.db'); if (freshV10) await migrateV10(path); await work(path); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
const oldTables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations',
  'bank_payment_modes', 'bank_create_evidence', 'bank_lifecycle_operations', 'bank_mode_identities',
  'credit_card_metadata', 'credit_card_create_evidence', 'credit_card_outstanding_metadata',
  'credit_card_outstanding_create_evidence', 'wallet_create_evidence', 'loan_create_evidence', 'investment_create_evidence', 'pending_account_create', 'pending_bank_lifecycle'];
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
async function save(journal: Owner, command: SharedV10CreateCommand) {
  assert.equal((await journal.stage(command)).status, 'prepared');
  assert.equal((await journal.commit(command)).status, 'committed');
  await journal.list(); await journal.acknowledge(command);
}
function loan(id = 'loan', currency = 'INR', zero = false): BasicLoanCreateCommand {
  const terms = { name: id, currency, principal: '100000', emiAmount: '5000',
    fees: '1000', otherCharges: '500', interestRate: '12', startDate: '2025-12-09', firstEmiDate: '2026-01-09' };
  const model = BASIC_LOAN_CALCULATION_MODEL;
  const effectiveDate = zero ? '2027-11-09' : date;
  const preview = prepareBasicLoanOpening({ model, terms, asOf: effectiveDate });
  assert.equal(preview.status, 'confirmation-required');
  return captureNewBasicLoanCreate({ ...terms, kind: 'loan', payloadVersion: 6, accountId: id, model,
    effectiveDate, confirmation: { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:' + id, opening: zero ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } }).command;
}

function counts(path: string) {
  return rows(path, ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations',
    'investment_create_evidence', 'pending_account_create', 'pending_bank_lifecycle']).map(table => table.length);
}


function investment(id = 'investment', currency = 'INR', zero = false): BasicInvestmentCreateCommand {
  const terms = { name: id, currency, amount: zero ? '0' : '100000.25',
    startDate: '2025-12-09', tenure: zero ? '' : '36' };
  const model = BASIC_INVESTMENT_OPENING_MODEL;
  const preview = prepareBasicInvestmentOpening({ model, terms, asOf: date });
  assert.equal(preview.status, 'confirmation-required');
  return captureNewBasicInvestmentCreate({ ...terms, kind: 'investment', payloadVersion: 7, accountId: id, model,
    effectiveDate: date, confirmation: { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey: preview.confirmationKey },
    operationKey: 'create:' + id, opening: zero ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt: at } }).command;
}

test('Exact V10 shares all six groups, both Card formats, both lifecycles and currency-separated opening history', async () => fixture(async path => {
  const v6 = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await v6.initialize(); } finally { await v6.close(); }
  const original = createIsolatedSharedV6AccountOwner(async () => driver(path));
  try { await original.stage(legacy()); await original.commit(legacy()); await original.list(); await original.acknowledge(legacy()); }
  finally { await original.close(); }
  const v7 = createGuardedOutstandingCardFixtureDatabase(async () => driver(path));
  try { await v7.initialize(); } finally { await v7.close(); }
  await migrateV8(path);
  await migrateV9(path);
  const v9 = priorOwner(path);
  try {
    for (const command of [cash(), loan()]) {
      await v9.stage(command); await v9.commit(command); await v9.list(); await v9.acknowledge(command);
    }
  } finally { await v9.close(); }
  const prior = rows(path, oldTables.filter(table => table !== 'investment_create_evidence'));
  await migrateV10(path);
  assert.deepEqual(rows(path, oldTables.filter(table => table !== 'investment_create_evidence')), prior);
  const current = owner(path);
  try {
    await save(current, investment());
    for (const command of [bank(), card(), wallet(), loan('usd-loan', 'USD'), investment('usd-investment', 'USD'), investment('zero', 'INR', true)]) await save(current, command);
    for (const [command, accountId] of [[legacy(), 'legacy'], [loan(), 'loan'], [investment(), 'investment']] as const) {
      assert.deepEqual(await current.stage(command), { status: 'replayed', accountId });
    }
    const newerCash = { ...cash(), accountId: 'cash2', name: 'cash2', operationKey: 'create:cash2', openingAmount: '0', opening: null };
    await save(current, newerCash);
    // A second nonzero Cash opening exercises the V10 mixed basic planner.
    const positiveCash = { ...cash(), ...common('cash3', '100') };
    await save(current, positiveCash);
    await current.bankLifecycle.stage(rename); await current.bankLifecycle.commit(rename);
    await current.list(); await current.bankLifecycle.acknowledge(rename);
    assert.equal((await current.manageCash({ kind: 'cash.rename', accountId: 'cash2', expectedName: 'cash2', name: 'Cash changed' })).status, 'updated');
    assert.equal((await current.manageCash({ kind: 'cash.rename', accountId: 'investment', expectedName: 'investment', name: 'Wrong' })).status, 'wrong-type');
    const list = await current.list();
    assert.equal(list.length, 12);
    assert.equal(list.find(row => row.account.id === 'loan')?.balance.minorUnits, -4926999);
    assert.equal(list.find(row => row.account.id === 'investment')?.balance.minorUnits, 10000025);
    assert.equal(list.find(row => row.account.id === 'zero')?.balance.minorUnits, 0);
    assert.deepEqual(list.find(row => row.account.id === 'usd-investment')?.balance, { currency: 'USD', minorUnits: 10000025 });
    assert.equal(list.find(row => row.account.id === 'bank')?.account.name, 'Renamed');
    assert.deepEqual((await current.readHistory('investment'))?.movements.map(row => [row.kind, row.money.minorUnits]), [['opening', 10000025]]);
    assert.deepEqual((await current.readHistory('zero'))?.movements, []);
    assert.deepEqual((await current.readHistory('loan'))?.movements.map(row => [row.kind, row.money.minorUnits]), [['opening', -4926999]]);
    assert.deepEqual((await current.readHistory('wallet'))?.movements.map(row => [row.kind, row.money.minorUnits]), [['opening', 2567]]);
    assert.deepEqual(counts(path), [12, 10, 10, 12, 3, 0, 0]);
  } finally { await current.close(); }
  const reopened = owner(path);
  try { assert.equal((await reopened.list()).length, 12); assert.deepEqual(counts(path), [12, 10, 10, 12, 3, 0, 0]); }
  finally { await reopened.close(); }
}, false));

test('V10 owner never migrates an unmigrated V9 file and V9 owner never opens V10', async () => fixture(async path => {
  await migrateV9(path);
  const prior = schema(path), priorRows = rows(path, oldTables.filter(table => table !== 'investment_create_evidence'));
  const current = owner(path);
  try { await assert.rejects(current.initialize()); } finally { await current.close(); }
  assert.deepEqual(schema(path), prior);
  assert.deepEqual(rows(path, oldTables.filter(table => table !== 'investment_create_evidence')), priorRows);
  await migrateV10(path);
  const migrated = schema(path), before = rows(path), old = priorOwner(path);
  try { await assert.rejects(old.initialize()); } finally { await old.close(); }
  assert.deepEqual(schema(path), migrated); assert.deepEqual(rows(path), before);
}, false));
for (const zero of [false, true]) {
  test('Investment explicit restart recovery for ' + (zero ? 'zero' : 'positive') + ' opening, no duplicate rows', async () => fixture(async path => {
    const command = investment('investment', 'INR', zero), first = owner(path);
    try {
      assert.equal((await first.stage(command)).status, 'prepared');
      assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 1, 0]);
    } finally { await first.close(); }
    const second = owner(path);
    try {
      await second.initialize();
      assert.deepEqual((await second.inspect()).create, { status: 'prepared', command });
      assert.deepEqual(counts(path), [0, 0, 0, 0, 0, 1, 0]);
      assert.equal((await second.resume(command)).status, 'committed');
      assert.deepEqual(counts(path), [1, zero ? 0 : 1, zero ? 0 : 1, 1, 1, 1, 0]);
      assert.equal((await second.commit(command)).status, 'committed');
    } finally { await second.close(); }
    const third = owner(path);
    try {
      assert.deepEqual((await third.inspect()).create, { status: 'committed', command, accountId: 'investment' });
      assert.equal((await third.list())[0].balance.minorUnits, zero ? 0 : 10000025);
      await assert.rejects(third.cancel(command));
      await third.acknowledge(command);
      assert.deepEqual(await third.stage(command), { status: 'replayed', accountId: 'investment' });
      assert.deepEqual(counts(path), [1, zero ? 0 : 1, zero ? 0 : 1, 1, 1, 0, 0]);
    } finally { await third.close(); }
  }));
}

test('Shared singleton rejects other create and lifecycle lanes while Investment is prepared; cancel removes only intent', async () => fixture(async path => {
  const current = owner(path), command = investment();
  try {
    await save(current, bank());
    await current.stage(command);
    for (const other of [cash(), card(), wallet(), loan(), investment('different'), { ...command, operationKey: 'another' }]) {
      await assert.rejects(current.stage(other));
      await assert.rejects(current.commit(other));
    }
    await assert.rejects(current.bankLifecycle.stage(rename));
    await assert.rejects(current.manageCash({ kind: 'cash.rename', accountId: 'bank', expectedName: 'bank', name: 'Other' }));
    await assert.rejects(current.cancel(investment('different')));
    await assert.rejects(current.acknowledge(command));
    assert.deepEqual(counts(path), [1, 1, 1, 1, 0, 1, 0]);
    await current.cancel(command);
    assert.deepEqual(counts(path), [1, 1, 1, 1, 0, 0, 0]);
    await current.bankLifecycle.stage(rename);
    await assert.rejects(current.stage(command));
    await current.bankLifecycle.cancel(rename);
    await save(current, command);
  } finally { await current.close(); }
}));

test('Investment collision and replay conflicts reject global account, operation, event and entry identities', async () => fixture(async path => {
  const current = owner(path), command = investment();
  try {
    await save(current, wallet());
    for (const patch of [{ accountId: 'wallet' }, { operationKey: 'create:wallet' },
      { operationKey: 'opening:wallet' }, { opening: { ...command.opening!, operationKey: 'create:wallet' } },
      { opening: { ...command.opening!, eventId: 'event:wallet' } },
      { opening: { ...command.opening!, entryId: 'entry:wallet' } }]) {
      await assert.rejects(current.stage({ ...command, ...patch }));
      assert.deepEqual(counts(path), [1, 1, 1, 1, 0, 0, 0]);
    }
    await save(current, command);
    const before = rows(path);
    await assert.rejects(current.stage({ ...command, accountId: 'changed' }));
    await assert.rejects(current.stage({ ...command, opening: { ...command.opening!, eventId: 'changed' } }));
    await assert.rejects(current.stage({ ...investment('another'), operationKey: command.operationKey }));
    assert.deepEqual(rows(path), before);
  } finally { await current.close(); }
}));

for (const statement of ['INSERT INTO accounts', 'INSERT INTO ledger_events', 'INSERT INTO ledger_entries',
  'INSERT INTO account_create_operations', 'INSERT INTO investment_create_evidence', 'UPDATE pending_account_create']) {
  test('Atomic Investment commit rollback after ' + statement + ' retains exact prepared intent', async () => fixture(async path => {
    const command = investment(), initial = owner(path);
    try { await initial.stage(command); } finally { await initial.close(); }
    const before = rows(path), prior = schema(path);
    let fired = false;
    const faulty = owner(path, { afterRun: sql => { if (sql.startsWith(statement)) { fired = true; throw Error('Synthetic commit interruption'); } } });
    try { await assert.rejects(faulty.commit(command)); assert.equal(fired, true); }
    finally { await faulty.close(); }
    assert.deepEqual(rows(path), before); assert.deepEqual(schema(path), prior);
    const recovered = owner(path);
    try {
      assert.equal((await recovered.inspect()).create.status, 'prepared');
      assert.equal((await recovered.resume(command)).status, 'committed');
      await recovered.list(); await recovered.acknowledge(command);
      assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    } finally { await recovered.close(); }
  }));
}

for (const action of ['stage', 'commit', 'acknowledge'] as const) {
  test('Lost Investment ' + action + ' response is recovered by exact inspection, not a new Save', async () => fixture(async path => {
    const command = investment(), normal = owner(path);
    try {
      if (action !== 'stage') await normal.stage(command);
      if (action === 'acknowledge') { await normal.commit(command); await normal.list(); }
    } finally { await normal.close(); }
    let armed = false, fired = false;
    const faulty = owner(path, { afterExec: sql => { if (armed && sql === 'COMMIT') { fired = true; throw Error('Lost response'); } } });
    try {
      await faulty.initialize(); armed = true;
      await assert.rejects(faulty[action](command)); assert.equal(fired, true);
    } finally { await faulty.close(); }
    const reopened = owner(path);
    try {
      const state = (await reopened.inspect()).create;
      assert.equal(state.status, action === 'stage' ? 'prepared' : action === 'commit' ? 'committed' : 'empty');
      if (action === 'stage') await reopened.resume(command);
      if (action !== 'acknowledge') { await reopened.list(); await reopened.acknowledge(command); }
      assert.deepEqual(await reopened.stage(command), { status: 'replayed', accountId: 'investment' });
      assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    } finally { await reopened.close(); }
  }));
}

for (const corruption of ['account', 'ledger', 'evidence', 'slot', 'orphan', 'movement'] as const) {
  test('V10 fails closed on Investment ' + corruption + ' without rewriting financial records', async () => fixture(async path => {
    const command = investment(), current = owner(path);
    try {
      if (corruption === 'slot') {
        const snapshot = captureBasicInvestmentCreateSnapshot(command);
        raw(path, db => db.prepare("INSERT INTO pending_account_create VALUES (1,7,'investment',?,?,7,?,'prepared',NULL)")
          .run(command.operationKey, snapshot.json + ' ', snapshot.canonicalPayload));
      } else {
        await save(current, command); await current.close();
        raw(path, db => {
          if (corruption === 'account') db.exec("UPDATE accounts SET name='Changed' WHERE id='investment'");
          if (corruption === 'ledger') db.exec("UPDATE ledger_entries SET minor_units=10000024 WHERE account_id='investment'");
          if (corruption === 'evidence') db.exec('DROP TRIGGER investment_evidence_update');
          if (corruption === 'orphan') db.exec("INSERT INTO accounts VALUES ('orphan','Orphan','investment','INR','active')");
          if (corruption === 'movement') db.exec("INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES ('extra','income','2026-12-09','2026-12-09T00:00:00.000Z','extra-key'); INSERT INTO ledger_entries VALUES ('extra-entry','extra','investment','INR',1)");
        });
      }
      const before = rows(path), prior = schema(path);
      await assert.rejects(current.inspect()); await assert.rejects(current.list()); await assert.rejects(current.stage(command));
      await current.close();
      assert.deepEqual(rows(path), before); assert.deepEqual(schema(path), prior);
    } finally { await current.close(); }
  }));
}


test('Retained structural Investment replay beyond new admission cap is recoverable, not new-write authority', async () => fixture(async path => {
  const terms = { name: 'x'.repeat(31), currency: 'INR', amount: '10000000.00', startDate: '2025-12-09', tenure: '36' };
  const confirmationKey = JSON.stringify({ contract: BASIC_INVESTMENT_OPENING_ATTESTATION, model: BASIC_INVESTMENT_OPENING_MODEL,
    terms: captureRetainedInvestmentEnteredTerms(terms), effectiveDate: date });
  const input = { ...investment(), ...terms, confirmation: { attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey } };
  const snapshot = captureBasicInvestmentCreateSnapshot(input), command = snapshot.command, current = owner(path);
  try { await assert.rejects(current.stage(command)); } finally { await current.close(); }
  raw(path, db => db.prepare("INSERT INTO pending_account_create VALUES (1,7,'investment',?,?,7,?,'prepared',NULL)")
    .run(command.operationKey, snapshot.json, snapshot.canonicalPayload));
  const reopened = owner(path);
  try {
    assert.deepEqual((await reopened.inspect()).create, { status: 'prepared', command });
    await reopened.resume(command); assert.equal((await reopened.list())[0].balance.minorUnits, 1000000000);
    await reopened.acknowledge(command);
    assert.deepEqual(await reopened.stage(command), { status: 'replayed', accountId: command.accountId });
  } finally { await reopened.close(); }
}));

test('Exact V10 recovery rejects an acknowledged Bank lifecycle key reused by Investment', async () => fixture(async path => {
  const current = owner(path), command = investment();
  try {
    await save(current, bank());
    await current.bankLifecycle.stage(rename); await current.bankLifecycle.commit(rename); await current.list(); await current.bankLifecycle.acknowledge(rename);
    const before = rows(path);
    await assert.rejects(current.stage({ ...command, operationKey: rename.operationKey }));
    await assert.rejects(current.stage({ ...command, opening: { ...command.opening!, operationKey: rename.operationKey } }));
    assert.deepEqual(rows(path), before);
    await save(current, command);
    assert.equal((await current.bankLifecycle.stage({ ...rename, expectedRevision: 1, operationKey: command.operationKey })).status, 'blocked');
  } finally { await current.close(); }
}));

for (const target of ['receipt', 'original'] as const) {
  test('V10 rejects tampered Investment ' + target + ' even when exact schema is restored', async () => fixture(async path => {
    const current = owner(path), command = investment();
    try { await save(current, command); } finally { await current.close(); }
    const prior = schema(path);
    raw(path, db => {
      const trigger = target === 'receipt' ? 'investment_receipt_update' : 'investment_evidence_update';
      const ddl = db.prepare("SELECT sql FROM sqlite_schema WHERE name=?").get(trigger)?.sql;
      assert.equal(typeof ddl, 'string');
      db.exec('DROP TRIGGER ' + trigger);
      if (target === 'receipt') db.exec("UPDATE account_create_operations SET canonical_payload='{}' WHERE operation_key='create:investment'");
      else db.exec("UPDATE investment_create_evidence SET command_json='{}' WHERE operation_key='create:investment'");
      db.exec(String(ddl));
    });
    assert.deepEqual(schema(path), prior);
    const before = rows(path), reopened = owner(path);
    try {
      await assert.rejects(reopened.initialize());
      await assert.rejects(reopened.stage(command));
    } finally { await reopened.close(); }
    assert.deepEqual(rows(path), before);
  }));
}
