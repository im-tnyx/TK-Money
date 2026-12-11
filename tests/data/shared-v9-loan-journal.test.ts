import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase,
  createGuardedWalletFixtureDatabase, createGuardedLoanFixtureDatabase } from '../../src/data/sqlite/account-upgrade';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV8AccountOwner, createIsolatedSharedV9AccountOwner,
  type SharedV9CreateCommand } from '../../src/data/accounts/shared-v6-account-journal';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import type { CreditCardCreateCommand } from '../../src/domain/accounts/credit-card/create-command';
import type { CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import type { WalletCreateCommand } from '../../src/domain/accounts/wallet/create-codec';
import { BASIC_LOAN_CALCULATION_MODEL } from '../../src/domain/accounts/loan/basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, prepareBasicLoanOpening } from '../../src/domain/accounts/loan/basic-opening';
import { captureNewBasicLoanCreate, captureBasicLoanCreateSnapshot, type BasicLoanCreateCommand } from '../../src/domain/accounts/loan/create-codec';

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
const priorOwner = (path: string) => createIsolatedSharedV8AccountOwner(async () => driver(path));
const owner = (path: string, faults: Faults = {}) => createIsolatedSharedV9AccountOwner(async () => driver(path, faults));
const loanFoundation = (path: string) => createGuardedLoanFixtureDatabase(async () => driver(path));
type Owner = ReturnType<typeof owner>;

async function migrateV8(path: string) {
  const db = createGuardedWalletFixtureDatabase(async () => driver(path));
  try { await db.initialize(); } finally { await db.close(); }
}
async function migrateV9(path: string) {
  const db = loanFoundation(path);
  try { await db.initialize(); } finally { await db.close(); }
}
async function fixture(work: (path: string) => Promise<void>, freshV8 = true) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-loan-v9-'));
  try { const path = join(dir, 'synthetic.db'); if (freshV8) await migrateV9(path); await work(path); }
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
    'loan_create_evidence', 'pending_account_create', 'pending_bank_lifecycle']).map(table => table.length);
}

test('Exact V9 shares all five account groups, old Card replay, both lifecycles and currency-separated opening history', async () => fixture(async path => {
  const v6 = createGuardedCreditCardFixtureDatabase(async () => driver(path));
  try { await v6.initialize(); } finally { await v6.close(); }
  const original = createIsolatedSharedV6AccountOwner(async () => driver(path));
  try { await original.stage(legacy()); await original.commit(legacy()); await original.list(); await original.acknowledge(legacy()); }
  finally { await original.close(); }
  const v7 = createGuardedOutstandingCardFixtureDatabase(async () => driver(path));
  try { await v7.initialize(); } finally { await v7.close(); }
  await migrateV8(path);
  const v8 = priorOwner(path);
  try {
    const existing = cash(); await v8.stage(existing); await v8.commit(existing); await v8.list(); await v8.acknowledge(existing);
  } finally { await v8.close(); }
  await migrateV9(path);
  const current = owner(path);
  try {
    await save(current, loan());
    for (const command of [bank(), card(), wallet(), loan('usd-loan', 'USD'), loan('paid', 'INR', true)]) await save(current, command);
    assert.deepEqual(await current.stage(legacy()), { status: 'replayed', accountId: 'legacy' });
    assert.deepEqual(await current.stage(loan()), { status: 'replayed', accountId: 'loan' });
    const newerCash = { ...cash(), accountId: 'cash2', name: 'cash2', operationKey: 'create:cash2',
      openingAmount: '0', opening: null };
    await save(current, newerCash);
    await current.bankLifecycle.stage(rename); await current.bankLifecycle.commit(rename);
    await current.list(); await current.bankLifecycle.acknowledge(rename);
    assert.equal((await current.manageCash({ kind: 'cash.rename', accountId: 'cash2', expectedName: 'cash2', name: 'Cash changed' })).status, 'updated');
    assert.equal((await current.manageCash({ kind: 'cash.rename', accountId: 'loan', expectedName: 'loan', name: 'Wrong' })).status, 'wrong-type');
    const list = await current.list();
    assert.equal(list.length, 9);
    assert.equal(list.find(row => row.account.id === 'loan')?.balance.minorUnits, -4926999);
    assert.equal(list.find(row => row.account.id === 'paid')?.balance.minorUnits, 0);
    assert.equal(list.find(row => row.account.id === 'usd-loan')?.balance.currency, 'USD');
    assert.equal(list.find(row => row.account.id === 'bank')?.account.name, 'Renamed');
    assert.deepEqual((await current.readHistory('loan'))?.movements.map(row => [row.kind, row.money.minorUnits]), [['opening', -4926999]]);
    assert.deepEqual((await current.readHistory('paid'))?.movements, []);
    assert.deepEqual((await current.readHistory('wallet'))?.movements.map(row => [row.kind, row.money.minorUnits]), [['opening', 2567]]);
    assert.deepEqual(counts(path), [9, 7, 7, 9, 3, 0, 0]);
  } finally { await current.close(); }
  const reopened = owner(path);
  try { assert.equal((await reopened.list()).length, 9); assert.deepEqual(counts(path), [9, 7, 7, 9, 3, 0, 0]); }
  finally { await reopened.close(); }
}, false));

for (const zero of [false, true]) {
  test('Loan explicit restart recovery for ' + (zero ? 'zero' : 'positive') + ' opening, no duplicate rows', async () => fixture(async path => {
    const command = loan('loan', 'INR', zero), first = owner(path);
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
      assert.deepEqual((await third.inspect()).create, { status: 'committed', command, accountId: 'loan' });
      assert.equal((await third.list())[0].balance.minorUnits, zero ? 0 : -4926999);
      await assert.rejects(third.cancel(command));
      await third.acknowledge(command);
      assert.deepEqual(await third.stage(command), { status: 'replayed', accountId: 'loan' });
      assert.deepEqual(counts(path), [1, zero ? 0 : 1, zero ? 0 : 1, 1, 1, 0, 0]);
    } finally { await third.close(); }
  }));
}

test('Shared singleton rejects other create and lifecycle lanes while Loan is prepared; cancel removes only intent', async () => fixture(async path => {
  const current = owner(path), command = loan();
  try {
    await save(current, bank());
    await current.stage(command);
    for (const other of [cash(), card(), wallet(), loan('different'), { ...command, operationKey: 'another' }]) {
      await assert.rejects(current.stage(other));
      await assert.rejects(current.commit(other));
    }
    await assert.rejects(current.bankLifecycle.stage(rename));
    await assert.rejects(current.manageCash({ kind: 'cash.rename', accountId: 'bank', expectedName: 'bank', name: 'Other' }));
    await assert.rejects(current.cancel(loan('different')));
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

test('Loan collision and replay conflicts reject global account, operation, event and entry identities', async () => fixture(async path => {
  const current = owner(path), command = loan();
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
    await assert.rejects(current.stage({ ...loan('another'), operationKey: command.operationKey }));
    assert.deepEqual(rows(path), before);
  } finally { await current.close(); }
}));

for (const statement of ['INSERT INTO accounts', 'INSERT INTO ledger_events', 'INSERT INTO ledger_entries',
  'INSERT INTO account_create_operations', 'INSERT INTO loan_create_evidence', 'UPDATE pending_account_create']) {
  test('Atomic Loan commit rollback after ' + statement + ' retains exact prepared intent', async () => fixture(async path => {
    const command = loan(), initial = owner(path);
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
  test('Lost Loan ' + action + ' response is recovered by exact inspection, not a new Save', async () => fixture(async path => {
    const command = loan(), normal = owner(path);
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
      assert.deepEqual(await reopened.stage(command), { status: 'replayed', accountId: 'loan' });
      assert.deepEqual(counts(path), [1, 1, 1, 1, 1, 0, 0]);
    } finally { await reopened.close(); }
  }));
}

for (const corruption of ['account', 'ledger', 'evidence', 'slot', 'orphan', 'movement'] as const) {
  test('V9 fails closed on Loan ' + corruption + ' without rewriting financial records', async () => fixture(async path => {
    const command = loan(), current = owner(path);
    try {
      if (corruption === 'slot') {
        const snapshot = captureBasicLoanCreateSnapshot(command);
        raw(path, db => db.prepare("INSERT INTO pending_account_create VALUES (1,6,'loan',?,?,6,?,'prepared',NULL)")
          .run(command.operationKey, snapshot.json + ' ', snapshot.canonicalPayload));
      } else {
        await save(current, command); await current.close();
        raw(path, db => {
          if (corruption === 'account') db.exec("UPDATE accounts SET name='Changed' WHERE id='loan'");
          if (corruption === 'ledger') db.exec("UPDATE ledger_entries SET minor_units=-4926998 WHERE account_id='loan'");
          if (corruption === 'evidence') db.exec('DROP TRIGGER loan_evidence_update');
          if (corruption === 'orphan') db.exec("INSERT INTO accounts VALUES ('orphan','Orphan','loan','INR','active')");
          if (corruption === 'movement') db.exec("INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES ('extra','income','2026-12-09','2026-12-09T00:00:00.000Z','extra-key'); INSERT INTO ledger_entries VALUES ('extra-entry','extra','loan','INR',1)");
        });
      }
      const before = rows(path), prior = schema(path);
      await assert.rejects(current.inspect()); await assert.rejects(current.list()); await assert.rejects(current.stage(command));
      await current.close();
      assert.deepEqual(rows(path), before); assert.deepEqual(schema(path), prior);
    } finally { await current.close(); }
  }));
}

test('Retained structural Loan replay beyond new admission cap is recoverable, not new-write authority', async () => fixture(async path => {
  const terms = { name: 'x'.repeat(31), currency: 'INR', principal: '10000000.00', emiAmount: '10000000.00',
    fees: '', otherCharges: '', interestRate: '0', startDate: '2025-12-09', firstEmiDate: '2026-01-09' };
  // The key is only a semantic binding, not user action evidence. Construct
  // synthetic retained intent as if admitted under an earlier input envelope.
  const amount = { currency: 'INR', minorUnits: 1000000000 };
  const normalized = { name: terms.name, currency: terms.currency, principal: amount, emiAmount: amount,
    fees: null, otherCharges: null, interestRateText: '0', startDate: terms.startDate, firstEmiDate: terms.firstEmiDate };
  const zero = { currency: 'INR', minorUnits: 0 };
  const confirmationKey = JSON.stringify({ contract: BASIC_LOAN_OPENING_ATTESTATION, model: BASIC_LOAN_CALCULATION_MODEL,
    terms: normalized, asOf: terms.startDate, installmentCount: 0, principal: zero, interest: zero, payment: zero, remaining: amount });
  const input = { ...loan(), ...terms, effectiveDate: terms.startDate,
    confirmation: { attestation: BASIC_LOAN_OPENING_ATTESTATION, confirmationKey } };
  const snapshot = captureBasicLoanCreateSnapshot(input), command = snapshot.command, current = owner(path);
  try { await assert.rejects(current.stage(command)); } finally { await current.close(); }
  raw(path, db => db.prepare("INSERT INTO pending_account_create VALUES (1,6,'loan',?,?,6,?,'prepared',NULL)")
    .run(command.operationKey, snapshot.json, snapshot.canonicalPayload));
  const reopened = owner(path);
  try {
    assert.deepEqual((await reopened.inspect()).create, { status: 'prepared', command });
    await reopened.resume(command); assert.equal((await reopened.list())[0].balance.minorUnits, -1000000000);
    await reopened.acknowledge(command);
    assert.deepEqual(await reopened.stage(command), { status: 'replayed', accountId: command.accountId });
  } finally { await reopened.close(); }
}));
