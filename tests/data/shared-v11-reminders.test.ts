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


const noNative: ReminderSchedulerFactory = () => ({
  async reconcile(accountId) { return { status: 'retry-required', accountId, reason: 'observation', scheduled: 0, cancelled: 0 }; },
  async requestPermission() { return { status: 'retry-required' }; },
});
const composition = (path: string, factory: ReminderSchedulerFactory = noNative) => createV11DevelopmentAccountComposition(
  async () => driver(path), work => work('INR'), factory, () => new Date(at));
const v11 = (path: string) => createSharedV11ReminderOwner(async () => driver(path));

test('V11 preserves all six V10 groups, history and receipts; financial writes and reminders survive reopen', async () => fixture(async path => {
  const prior = owner(path);
  const commands = [cash(), bank(), card(), wallet(), loan(), investment()];
  try { for (const command of commands) await save(prior, command); } finally { await prior.close(); }
  const before = rows(path), ddl = schema(path).objects;
  const current = v11(path);
  try {
    await current.initialize();
    assert.equal(schema(path).version, 11);
    assert.deepEqual(schema(path).objects.filter(row => row.name !== 'payment_reminder_preferences'), ddl);
    assert.deepEqual(rows(path), before);
    const preferences = await current.reminders.read('card');
    assert.equal(preferences.revision, 0); assert.equal(preferences.rules, null);
    const command = { payloadVersion: 1, accountId: 'card', operationKey: 'reminder:test', expectedRevision: 0,
      expectedDueDay: 15, rules: DEFAULT_REMINDER_RULES };
    assert.equal((await current.reminders.save(command)).status, 'saved');
    assert.equal((await current.reminders.save(command)).status, 'replayed');
    assert.deepEqual(rows(path), before);
    for (const id of ['cash', 'bank', 'wallet', 'loan', 'investment']) await assert.rejects(current.reminders.read(id));
    for (const command of commands) {
      assert.equal((await current.readHistory(command.accountId))?.account.id, command.accountId);
      if (command.kind === 'cash') await assert.rejects(current.stage(command));
      else assert.equal((await current.stage(command)).status, 'replayed');
    }
    for (const command of [
      { ...cash(), ...common('cash2', '100') }, { ...bank(), ...common('bank2', '-12.34'), paymentModes: [] },
      { ...card(), ...common('card2', '7500') }, wallet('wallet2'), loan('loan2'), investment('investment2')
    ]) await save(current, command);
    await current.bankLifecycle.stage(rename); await current.bankLifecycle.commit(rename); await current.list(); await current.bankLifecycle.acknowledge(rename);
    const addMode: BankLifecycleCommand = { kind: 'bank.mode.add', accountId: 'bank', expectedRevision: 1,
      operationKey: 'v11:add-mode', mode: { id: 'bank:debit', kind: 'debitCard', name: 'Daily Card' } };
    await current.bankLifecycle.stage(addMode); await current.bankLifecycle.commit(addMode); await current.list(); await current.bankLifecycle.acknowledge(addMode);
    assert.equal((await current.manageCash({ kind: 'cash.rename', accountId: 'cash', expectedName: 'cash', name: 'Cash changed' })).status, 'updated');
    assert.equal((await current.manageCash({ kind: 'cash.archive', accountId: 'cash', expectedName: 'Cash changed' })).status, 'nonzero-balance');
    await save(current, { ...cash(), ...common('zero-cash', '0'), openingAmount: '0', opening: null });
    assert.equal((await current.manageCash({ kind: 'cash.archive', accountId: 'zero-cash', expectedName: 'zero-cash' })).status, 'updated');
    const disabled = await current.reminders.save({ ...command, operationKey: 'reminder:disable', expectedRevision: 1, rules: [] });
    assert.deepEqual(disabled.preferences.rules, []);
  } finally { await current.close(); }
  const reopened = v11(path);
  try { const list = await reopened.list(); assert.equal(list.length, 13);
    assert.equal(list.find(row => row.account.id === 'cash')?.account.name, 'Cash changed');
    assert.equal(list.find(row => row.account.id === 'zero-cash')?.account.status, 'archived');
    assert.equal(list.find(row => row.account.id === 'bank')?.account.name, 'Renamed');
    assert.equal(list.find(row => row.account.id === 'bank')?.paymentModes.length, 2);
    assert.deepEqual((await reopened.reminders.read('card')).rules, []); }
  finally { await reopened.close(); }
  const old = owner(path);
  try { await assert.rejects(old.initialize()); } finally { await old.close(); }
}));

test('V11 live fresh V0 keeps atomic Default Cash once; restart preserves the exact financial rows', async () => fixture(async path => {
  const current = composition(path);
  assert.equal(await current.initialize(), true);
  const snapshot = current.getSnapshot(); assert.equal(snapshot.status, 'runtime');
  assert.equal(schema(path).version, 12);
  const before = rows(path);
  assert.equal(before[0].length, 1); assert.equal(before[1].length, 0); assert.equal(before[3].length, 1);
  assert.equal(before[0][0].type, 'cash'); assert.equal(before[0][0].name, 'Cash');
  assert.equal(await current.close(), true);
  const reopened = composition(path);
  try { assert.equal(await reopened.initialize(), true); assert.deepEqual(rows(path), before); }
  finally { await reopened.close(); }
}, false));

test('V11 live existing empty V10 never backfills Cash and native construction failure cannot block Account', async () => fixture(async path => {
  const current = composition(path, () => { throw new Error('Unsupported native module'); });
  try {
    assert.equal(await current.initialize(), true);
    assert.equal(current.getSnapshot().status, 'runtime'); assert.equal(schema(path).version, 12);
    assert.deepEqual(rows(path)[0], []);
  } finally { await current.close(); }
}));

for (const committed of [false, true]) test('V11 defers migration and preserves explicit V10 ' + (committed ? 'committed' : 'prepared') + ' recovery', async () => fixture(async path => {
  const prior = owner(path); await prior.stage(card()); if (committed) await prior.commit(card()); await prior.close();
  const before = rows(path), current = composition(path);
  try {
    assert.equal(await current.initialize(), true);
    const snapshot = current.getSnapshot(); assert.equal(snapshot.status, 'runtime');
    if (snapshot.status === 'runtime') assert.equal(snapshot.value.status, 'recovering');
    assert.equal(current.getReminders(), null); assert.equal(schema(path).version, 10); assert.deepEqual(rows(path), before);
  } finally { await current.close(); }
}));

test('V11 migration failure rolls back DDL/version without modifying V10 evidence', async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  const before = rows(path), original = schema(path);
  const broken = createSharedV11ReminderOwner(async () => driver(path, { afterExec(sql) {
    if (sql.startsWith('CREATE TABLE payment_reminder_preferences')) throw new Error('synthetic DDL failure');
  } }));
  try { await assert.rejects(broken.initialize()); } finally { await broken.close(); }
  assert.deepEqual(rows(path), before); assert.deepEqual(schema(path), original);
  const retry = v11(path); try { await retry.initialize(); assert.deepEqual(rows(path), before); } finally { await retry.close(); }
}));

test('V11 reminder effects exclude financial editors, refresh and close without blocking later Account access', async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  let release!: () => void, started!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const current = composition(path, () => ({
    async reconcile(accountId) { started(); await held; return { status: 'retry-required', accountId, reason: 'observation', scheduled: 0, cancelled: 0 }; },
    async requestPermission() { return { status: 'retry-required' }; },
  }));
  try {
    assert.equal(await current.initialize(), true);
    const service = current.getReminders(); assert.ok(service);
    const running = service.reconcile('card'); await entered;
    const state = current.getSnapshot(); assert.equal(state.status, 'runtime');
    if (state.status !== 'runtime') throw new Error('Missing Account runtime');
    assert.equal(state.runtime.attachEditor(() => { throw new Error('must not enter'); }), null);
    assert.equal(await state.runtime.refresh(), false); assert.equal(await current.close(), false);
    release(); assert.equal((await running).status, 'observed');
    assert.equal(await state.runtime.refresh(), true);
    assert.equal((await service.load('card')).status, 'loaded');
  } finally { release(); await current.close(); }
}));

for (const extra of ['CREATE INDEX unexpected_reminder_index ON payment_reminder_preferences(revision)',
    'CREATE TABLE unexpected (id TEXT) STRICT']) test('V11 exact owner refuses unexpected schema: ' + extra, async () => fixture(async path => {
  const current = v11(path); await current.initialize(); await current.close(); raw(path, db => db.exec(extra));
  const before = rows(path), reopen = v11(path);
  try { await assert.rejects(reopen.initialize()); } finally { await reopen.close(); }
  assert.deepEqual(rows(path), before);
}));

test('corrupt V11 reminder preference blocks V12 admission without changing financial records', async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  const migrated = v11(path); await migrated.initialize(); await migrated.close();
  raw(path, db => db.prepare('INSERT INTO payment_reminder_preferences VALUES (?,?,?)').run('card', 1, '{invalid'));
  const before = rows(path), current = composition(path);
  try {
    assert.equal(await current.initialize(), false);
    assert.equal(current.getSnapshot().status, 'inspection-required');
    assert.equal(schema(path).version, 11);
    assert.deepEqual(rows(path), before);
  } finally { await current.close(); }
}));

test('startup and resume reconciliation never opts an unconfigured account in or prompts for permission', async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  let schedules = 0, prompts = 0;
  const current = composition(path, () => ({
    async reconcile(accountId) { schedules++; return { status: 'retry-required', accountId, reason: 'observation', scheduled: 0, cancelled: 0 }; },
    async requestPermission() { prompts++; return { status: 'retry-required' }; },
  }));
  try {
    await current.initialize(); await current.reconcileReminders();
    assert.equal(schedules, 0); assert.equal(prompts, 0);
    const result = await current.getReminders()!.save({ payloadVersion: 1, accountId: 'card', operationKey: 'disable',
      expectedRevision: 0, expectedDueDay: 15, rules: [] });
    assert.equal(result.status, 'confirmed'); assert.equal(schedules, 1);
    await current.reconcileReminders(); assert.equal(schedules, 2); assert.equal(prompts, 0);
  } finally { await current.close(); }
}));

test('V11 pending financial work survives reopen and blocks preferences until explicit recovery', async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  const current = v11(path); await current.initialize(); await current.stage(wallet('pending-wallet')); await current.close();
  const before = rows(path), reopened = v11(path);
  try {
    await reopened.initialize(); await assert.rejects(reopened.reminders.read('card'));
    assert.equal((await reopened.inspect()).create.status, 'prepared'); assert.deepEqual(rows(path), before);
    await reopened.cancel(wallet('pending-wallet'));
    assert.equal((await reopened.reminders.read('card')).revision, 0);
  } finally { await reopened.close(); }
}));

test('development owner keeps V11 recovery available before V12 migration', async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  const v11Owner = v11(path);
  try { await v11Owner.initialize(); await v11Owner.stage(wallet('pending-v12')); }
  finally { await v11Owner.close(); }
  const before = rows(path), current = composition(path);
  try {
    assert.equal(await current.initialize(), true);
    assert.equal(schema(path).version, 11);
    assert.deepEqual(rows(path), before);
    const state = current.getSnapshot();
    assert.equal(state.status, 'runtime');
    if (state.status === 'runtime') assert.equal(state.value.status, 'recovering');
  } finally { await current.close(); }
}));


for (const action of ['reconcile', 'save'] as const) test('stalled native inventory releases Account after timeout without late effects: ' + action, async () => fixture(async path => {
  const prior = owner(path); await save(prior, card()); await prior.close();
  let expire: (() => void) | undefined, observed!: () => void, resolveInventory!: (value: unknown) => void;
  const entered = new Promise<void>(resolve => { observed = resolve; });
  const inventory = new Promise<unknown>(resolve => { resolveInventory = resolve; });
  let nativeReads = 0, nativeEffects = 0;
  const unavailable = async () => { nativeEffects++; throw new Error('Must not reach another native operation'); };
  const sdk: LocalExpoNotificationSdk = {
    dateType: 'date' as LocalExpoNotificationSdk['dateType'], calendarType: 'calendar' as LocalExpoNotificationSdk['calendarType'], defaultImportance: 5,
    getPermissionsAsync: unavailable, requestPermissionsAsync: unavailable,
    getNotificationChannelAsync: unavailable, setNotificationChannelAsync: unavailable, getNextTriggerDateAsync: unavailable,
    scheduleNotificationAsync: unavailable, cancelScheduledNotificationAsync: unavailable,
    async getAllScheduledNotificationsAsync() { nativeReads++; observed(); return inventory; },
  };
  const current = composition(path, repository => {
    const api = createLocalExpoReminderApi(async () => sdk, callback => { expire = callback; return () => {}; });
    return createPaymentReminderScheduler(createExpoPaymentReminderPort(api, 'android',
      createDeviceReminderContextReader(repository.read, 3, () => at), () => at), 60);
  });
  try {
    assert.equal(await current.initialize(), true);
    const service = current.getReminders(); assert.ok(service);
    const running = action === 'save' ? service.save({ payloadVersion: 1, accountId: 'card', operationKey: 'timeout:save',
      expectedRevision: 0, expectedDueDay: 15, rules: DEFAULT_REMINDER_RULES }) : service.reconcile('card'); await entered;
    const state = current.getSnapshot(); assert.equal(state.status, 'runtime');
    if (state.status !== 'runtime') throw new Error('Missing runtime');
    assert.equal(await state.runtime.refresh(), false);
    assert.ok(expire, 'Stalled native work must have a bounded deadline'); expire();
    const result = await running;
    assert.equal(result.status, action === 'save' ? 'confirmed' : 'observed');
    if (result.status === 'observed' || result.status === 'confirmed') assert.equal(result.scheduling.status, 'retry-required');
    const loaded = await service.load('card'); assert.equal(loaded.status, 'loaded');
    if (loaded.status === 'loaded') assert.equal(loaded.preferences.revision, action === 'save' ? 1 : 0);
    assert.equal(await state.runtime.refresh(), true);
    const lease = state.runtime.attachEditor(() => { throw new Error('Not needed until actual form Save'); });
    assert.ok(lease); assert.equal(lease.release(), true);
    resolveInventory([]); await new Promise<void>(resolve => setImmediate(resolve));
    await service.reconcile('card');
    assert.equal(nativeReads, 1); assert.equal(nativeEffects, 0);
    assert.equal(await state.runtime.refresh(), true);
  } finally { resolveInventory([]); await current.close(); }
}));
