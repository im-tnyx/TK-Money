import { createLocalExpoReminderApi, type LocalExpoNotificationSdk } from '../../src/platform/reminders/native-payment-reminder-scheduler';
import { createExpoPaymentReminderPort } from '../../src/platform/reminders/expo-payment-reminder-port';
import { createPaymentReminderScheduler } from '../../src/platform/reminders/payment-reminder-scheduler';
import { createDeviceReminderContextReader } from '../../src/platform/reminders/device-reminder-context';
import { createSharedV11ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { createV11DevelopmentAccountComposition, type ReminderSchedulerFactory } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { DEFAULT_REMINDER_RULES } from '../../src/domain/reminders/payment-reminder';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  try { assert.equal((await journal.stage(command)).status, 'prepared'); } catch (error) { throw new Error('stage ' + command.kind + ' ' + command.accountId, { cause: error }); }
  try { assert.equal((await journal.commit(command)).status, 'committed'); } catch (error) { throw new Error('commit ' + command.kind + ' ' + command.accountId, { cause: error }); }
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



export { driver, fixture, cash, bank, card, wallet, loan, investment, common, save, owner, at, rows, schema };
export async function seedSix(path: string) {
  const prior = owner(path);
  try {
    for (const command of [cash(), bank(), card(), wallet(), loan(), investment(), { ...cash(), ...common('archived', '0'), openingAmount: '0', opening: null }]) await save(prior, command as SharedV10CreateCommand);
    await prior.manageCash({ kind: 'cash.archive', accountId: 'archived', expectedName: 'archived' });
  } finally { await prior.close(); }
  const current = createSharedV11ReminderOwner(async () => driver(path));
  try { await current.reminders.save({ payloadVersion: 1, accountId: 'card', operationKey: 'backup:reminder', expectedRevision: 0, expectedDueDay: 15, rules: DEFAULT_REMINDER_RULES }); }
  finally { await current.close(); }
}
