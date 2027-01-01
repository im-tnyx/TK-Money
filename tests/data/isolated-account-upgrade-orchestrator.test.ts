import assert from 'node:assert/strict';
import { createAccountPresentationContinuity, accountPresentationPending } from '../../src/features/accounts/account-presentation-continuity';
import type { AccountOverview } from '../../src/features/accounts/account-overview';
import { createAccountStorageStartup } from '../../src/platform/accounts/account-storage-startup';
import { spawnSync } from 'node:child_process';
import { INVESTMENT_MIGRATIONS } from '../../src/data/sqlite/investment-migrations';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { createProcessExclusiveConnectionOpener } from '../../src/data/sqlite/native-database';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { INITIAL_MIGRATIONS } from '../../src/data/sqlite/schema';
import { createGuardedSharedAccountDatabase, createGuardedSharedV4AccountDatabase, createGuardedSharedV5AccountDatabase,
  createGuardedCreditCardFixtureDatabase, createGuardedOutstandingCardFixtureDatabase, createGuardedWalletFixtureDatabase,
  createGuardedLoanFixtureDatabase, createGuardedInvestmentFixtureDatabase, createFreshV10DevelopmentDatabase } from '../../src/data/sqlite/account-upgrade';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { captureBasicSharedCreateSnapshot } from '../../src/data/accounts/shared-account-journal';
import { createSharedAccountJournal, createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { createIsolatedSharedV6AccountOwner, createIsolatedSharedV7AccountOwner, createIsolatedSharedV8AccountOwner,
  createIsolatedSharedV9AccountOwner, createIsolatedSharedV10AccountOwner } from '../../src/data/accounts/shared-v6-account-journal';
import { getIntegratedAccountStatus, dispatchIntegratedAccountAction, canRecoverAccount, type IntegratedAccountAction } from '../../src/features/accounts/account-recovery-presentation';
import { createIntegratedAccountScreenAdapter, type IntegratedAccountEntry } from '../../src/features/accounts/integrated-account-screen-adapter';
import { createIntegratedAccountCompositionNavigation } from '../../src/features/accounts/integrated-account-composition-navigation';
import { bindIntegratedAddAccount } from '../../src/features/accounts/integrated-add-account-binding';
import { bindIntegratedAccountDetail, type IntegratedDetailBinding } from '../../src/features/accounts/integrated-account-detail-binding';
import { bindIntegratedManageAccounts, type IntegratedManagementBinding } from '../../src/features/accounts/integrated-manage-accounts-binding';
import { buildAccountDetail } from '../../src/features/accounts/account-detail-model';
import { formatAccountAmount } from '../../src/features/accounts/account-overview';
import type { V10Runtime } from '../../src/features/accounts/application/investment-confirmation-interaction';
import { buildIntegratedAccountOverviewPresentation, requestIntegratedOverviewRefresh, type IntegratedOverviewAdapter } from '../../src/features/accounts/integrated-account-overview-presentation';
import { createSettingsNavigationGate } from '../../src/features/settings/settings-navigation';
import { createIsolatedAccountUpgradeOrchestrator, createIsolatedV10AccountComposition, createV10DevelopmentAccountComposition, type IntegratedV10Snapshot } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import type { SharedV10CreateCommand, CreateJournalState, CreateStageResult } from '../../src/features/accounts/application/shared-v6-account-repository';
import type { BankLifecycleJournal } from '../../src/features/accounts/application/bank-lifecycle-journal';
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
import { captureNewBasicInvestmentCreate, type BasicInvestmentCreateCommand } from '../../src/domain/accounts/investment/create-codec';

const date = '2026-12-09', at = '2026-12-09T00:00:00.000Z';
const verifiedCurrency = async <T>(work: (currency: 'INR') => Promise<T>): Promise<T> => work('INR');
const defaultCashRows = [{ account: { id: 'account:default-cash:v1', name: 'Cash', type: 'cash', currency: 'INR', status: 'active' },
  balance: { currency: 'INR', minorUnits: 0 }, paymentModes: [] }];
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


type Version = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
type Phase = 'prepared' | 'committed' | 'acknowledged';
type Open = () => Promise<SqliteDriver>;
type Owner = ReturnType<typeof createIsolatedAccountUpgradeOrchestrator>;
type Faults = { open?: (db: DatabaseSync, ordinal: number) => void; beforeExec?: (sql: string) => void;
  afterExec?: (sql: string) => void; beforeClose?: () => void; afterRun?: (sql: string) => void;
  beforeAll?: (sql: string) => void; awaitAll?: (sql: string) => Promise<void> };
async function fixture(work: (path: string, open: Open, stats: { opens: number; active: number; peak: number }, faults: Faults) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-exclusive-upgrade-'));
  const path = join(dir, 'synthetic.db'), stats = { opens: 0, active: 0, peak: 0 }, faults: Faults = {};
  const handles = new Set<DatabaseSync>();
  async function open(): Promise<SqliteDriver> {
    assert.equal(stats.active, 0, 'no simultaneous owner connections');
    const db = new DatabaseSync(path);
    handles.add(db); stats.opens++; stats.active++; stats.peak = Math.max(stats.active, stats.peak);
    faults.open?.(db, stats.opens);
    return {
      exec: async sql => { faults.beforeExec?.(sql); db.exec(sql); faults.afterExec?.(sql); },
      first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
      all: async <T>(sql: string, params: readonly SqliteValue[]) => { faults.beforeAll?.(sql); await faults.awaitAll?.(sql); return db.prepare(sql).all(...params) as T[]; },
      run: async (sql, params) => { const changes = Number(db.prepare(sql).run(...params).changes); faults.afterRun?.(sql); return { changes }; },
      close: async () => { faults.beforeClose?.(); db.close(); handles.delete(db); stats.active--; },
    };
  }
  try { await work(path, open, stats, faults); }
  finally { for (const db of handles) db.close(); rmSync(dir, { recursive: true, force: true }); }
}
function raw(path: string, work: (db: DatabaseSync) => void) {
  const db = new DatabaseSync(path);
  try { work(db); } finally { db.close(); }
}
function physical(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const version = db.prepare('PRAGMA user_version').get()?.user_version;
    const objects = db.prepare("SELECT name,type,sql FROM sqlite_schema WHERE substr(name,1,7)<>'sqlite_' ORDER BY name").all();
    const records = Object.fromEntries(objects.filter(row => row.type === 'table').map(row => {
      const name = String(row.name); assert.match(name, /^[a-z_]+$/);
      return [name, db.prepare('SELECT * FROM ' + name + ' ORDER BY 1').all()];
    }));
    return { version, objects, records };
  } finally { db.close(); }
}
function ready(owner: Owner) {
  const state = owner.getSnapshot(); assert.equal(state.status, 'ready'); return state;
}
function pending(owner: Owner, version: Version, lane: 'create' | 'bank-lifecycle', phase: 'prepared' | 'committed') {
  const state = owner.getSnapshot(); assert.equal(state.status, 'recovery');
  assert.equal(state.version, version); assert.equal(state.pending.lane, lane);
  assert.equal(state.pending.state.status, phase); assert.equal(state.busy, false); return state;
}
async function seed<C extends SharedV10CreateCommand>(journal: {
  stage(command: C): Promise<CreateStageResult<C>>; commit(command: C): Promise<CreateJournalState<C>>;
  acknowledge(command: C): Promise<void>; list(): Promise<readonly unknown[]>;
}, command: C, phase: Phase) {
  const staged = await journal.stage(command); assert.equal(staged.status, 'prepared');
  if (phase === 'prepared') return;
  const committed = await journal.commit(staged.command); assert.equal(committed.status, 'committed');
  if (phase === 'acknowledged') { await journal.list(); await journal.acknowledge(committed.command); }
}
async function seedBank(journal: BankLifecycleJournal, phase: Phase) {
  const staged = await journal.stage(rename); assert.equal(staged.status, 'prepared');
  if (phase === 'prepared') return;
  const committed = await journal.commit(staged.command); assert.equal(committed.status, 'committed');
  if (phase === 'acknowledged') await journal.acknowledge(committed.command);
}
const retainedCash: CashCreateCommand = { ...common('preserved', '10.25'), kind: 'cash', openingAmount: '10.25' };
async function prepare(open: Open, version: Version, phase: Phase, lane: 'create' | 'bank-lifecycle' = 'create') {
  if (version === 2) {
    const db = createSqliteDatabase(open, CASH_JOURNAL_MIGRATIONS);
    try { await db.initialize(); const journal = { ...createCashJournal(db), list: createCashRepository(db).list };
      await seed(journal, retainedCash, 'acknowledged'); await seed(journal, cash(), phase);
    } finally { await db.close(); }
    return;
  }
  if (version === 3 || version === 4 || version === 5) {
    const db = version === 3 ? createGuardedSharedAccountDatabase(open) : version === 4 ?
      createGuardedSharedV4AccountDatabase(open) : createGuardedSharedV5AccountDatabase(open);
    try {
      await db.initialize();
      const journal = version === 3 ? createSharedAccountJournal(db) : version === 4 ?
        createSharedV4AccountJournal(db) : createSharedV5AccountJournal(db);
      await seed(journal, retainedCash, 'acknowledged'); await seed(journal, bank(), 'acknowledged');
      if (lane === 'bank-lifecycle') { assert.equal(version, 5); await seedBank(createBankLifecycleJournal(db), phase); }
      else await seed(journal, cash(), phase);
    } finally { await db.close(); }
    return;
  }
  const migration = version === 6 ? createGuardedCreditCardFixtureDatabase(open) :
    version === 7 ? createGuardedOutstandingCardFixtureDatabase(open) : version === 8 ? createGuardedWalletFixtureDatabase(open) :
    version === 9 ? createGuardedLoanFixtureDatabase(open) : createGuardedInvestmentFixtureDatabase(open);
  try { await migration.initialize(); } finally { await migration.close(); }
  async function populate<C extends SharedV10CreateCommand>(j: {
    initialize(): Promise<void>; close(): Promise<void>; stage(command: C): Promise<CreateStageResult<C>>;
    commit(command: C): Promise<CreateJournalState<C>>; acknowledge(command: C): Promise<void>; list(): Promise<readonly unknown[]>;
    bankLifecycle: BankLifecycleJournal;
  }, special: C, baseCash: C, baseBank: C) {
    try {
      await j.initialize(); await seed(j, baseCash, 'acknowledged'); await seed(j, baseBank, 'acknowledged');
      if (lane === 'bank-lifecycle') { await seed(j, special, 'acknowledged'); await seedBank(j.bankLifecycle, phase); }
      else await seed(j, special, phase);
    } finally { await j.close(); }
  }
  switch (version) {
    case 6: await populate(createIsolatedSharedV6AccountOwner(open), legacy(), retainedCash, bank()); break;
    case 7: await populate(createIsolatedSharedV7AccountOwner(open), card(), retainedCash, bank()); break;
    case 8: await populate(createIsolatedSharedV8AccountOwner(open), wallet(), retainedCash, bank()); break;
    case 9: await populate(createIsolatedSharedV9AccountOwner(open), loan(), retainedCash, bank()); break;
    case 10: await populate(createIsolatedSharedV10AccountOwner(open), investment(), retainedCash, bank()); break;
  }
}
function preserved(before: ReturnType<typeof physical>, after: ReturnType<typeof physical>) {
  for (const [table, records] of Object.entries(before.records)) {
    if (table.startsWith('pending_')) continue; // idle singleton shape intentionally evolves
    assert.deepEqual(after.records[table], records, table);
  }
}
function checkpoints(owner: Owner) {
  const steps: string[] = [];
  const stop = owner.subscribe(() => {
    const state = owner.getSnapshot(); if (state.status === 'migrating') steps.push(state.version + '->' + state.target);
  });
  return { steps, stop };
}

test('M01 empty V0 traverses each checkpoint with one connection, no rows and no new-write port', async () => fixture(async (path, open, stats) => {
  const owner = createIsolatedAccountUpgradeOrchestrator(open), other = createIsolatedAccountUpgradeOrchestrator(open);
  const observed = checkpoints(owner);
  assert.equal(stats.opens, 0);
  const initialization = owner.initialize();
  assert.equal(await owner.initialize(), false);
  assert.equal(await other.initialize(), false);
  assert.equal(await owner.close(), false);
  assert.equal(await initialization, true);
  assert.deepEqual(observed.steps, ['0->3','3->4','4->5','5->6','6->7','7->8','8->9','9->10']);
  observed.stop();
  assert.deepEqual(ready(owner).rows, []);
  assert.equal(Object.hasOwn(owner, 'stage'), false);
  assert.equal(Object.hasOwn(owner, 'runtime'), false);
  assert.equal(stats.active, 1); assert.equal(stats.peak, 1);
  assert.equal(await owner.close(), true);
  assert.equal(stats.active, 0);
  assert.equal(await owner.initialize(), false);
  const retained = physical(path); assert.equal(retained.version, 10);
  assert.equal(await other.initialize(), true);
  assert.deepEqual(ready(other).rows, []);
  assert.equal(await other.close(), true);
  assert.deepEqual(physical(path), retained);
}));

for (const version of [2,3,4,5,6,7,8,9] as const) {
  test('M02 populated V' + version + ' advances from exact observed version and preserves every old financial row', async () => fixture(async (path, open, stats) => {
    await prepare(open, version, 'acknowledged');
    const before = physical(path), owner = createIsolatedAccountUpgradeOrchestrator(open), observed = checkpoints(owner);
    assert.equal(before.version, version);
    try {
      assert.equal(await owner.initialize(), true);
      const result = ready(owner);
      assert.equal(result.rows.length, version === 2 ? 2 : 3);
      assert.equal(result.rows.find(row => row.account.id === 'preserved')?.balance.minorUnits, 1025);
      assert.equal(observed.steps[0], version === 2 ? '2->3' : version + '->' + (version + 1));
      assert.equal(observed.steps.at(-1), '9->10');
      assert.equal(stats.peak, 1);
    } finally { observed.stop(); assert.equal(await owner.close(), true); }
    const after = physical(path); assert.equal(after.version, 10); preserved(before, after);
    assert.deepEqual(after.records.pending_account_create, []); assert.deepEqual(after.records.pending_bank_lifecycle, []);
    assert.equal(stats.active, 0);
  }));

  for (const phase of ['prepared','committed'] as const) {
    test('M03 V' + version + ' ' + phase + ' exact create recovery blocks migration until explicit continuation', async () => fixture(async (path, open, stats) => {
      await prepare(open, version, phase);
      const before = physical(path), first = createIsolatedAccountUpgradeOrchestrator(open), observed = checkpoints(first);
      assert.equal(await first.initialize(), true);
      const original = pending(first, version, 'create', phase);
      assert.deepEqual(observed.steps, []); observed.stop();
      assert.equal(await first.recover(phase === 'prepared' ? 'acknowledge' : 'cancel', original), false);
      assert.equal(await first.continueUpgrade(original), false);
      assert.equal(await first.recover('inspect', original), true);
      assert.equal(await first.recover('resume', original), false); // stale snapshot
      assert.equal(await first.close(), true);
      assert.deepEqual(physical(path), before); // restart inspection did not post
      const owner = createIsolatedAccountUpgradeOrchestrator(open);
      try {
        assert.equal(await owner.initialize(), true);
        let state = pending(owner, version, 'create', phase);
        assert.deepEqual(state.pending, original.pending);
        if (phase === 'prepared') {
          const call = owner.recover('resume', state);
          assert.equal(await owner.recover('resume', state), false);
          assert.equal(await call, true);
          state = pending(owner, version, 'create', 'committed');
        }
        assert.equal(await owner.recover('acknowledge', state), true);
        const continuation = owner.getSnapshot(); assert.equal(continuation.status, 'continue-required');
        assert.equal(continuation.version, version); assert.equal(stats.active, 0);
        assert.equal(physical(path).version, version);
        assert.equal(await owner.continueUpgrade(continuation), true);
        assert.equal(ready(owner).rows.length, version === 2 ? 2 : 3);
        assert.equal(await owner.continueUpgrade(continuation), false);
      } finally { assert.equal(await owner.close(), true); }
      assert.equal(physical(path).version, 10); assert.equal(stats.peak, 1);
    }));
  }
}

for (const version of [5,6,7,8,9] as const) {
  for (const phase of ['prepared','committed'] as const) {
    test('M04 V' + version + ' ' + phase + ' Bank lifecycle resumes or acknowledges before adjacent upgrade', async () => fixture(async (path, open) => {
      await prepare(open, version, phase, 'bank-lifecycle');
      const owner = createIsolatedAccountUpgradeOrchestrator(open);
      try {
        assert.equal(await owner.initialize(), true);
        let state = pending(owner, version, 'bank-lifecycle', phase);
        if (phase === 'prepared') {
          assert.equal(await owner.recover('resume', state), true);
          state = pending(owner, version, 'bank-lifecycle', 'committed');
        }
        assert.equal(await owner.recover('acknowledge', state), true);
        const continuation = owner.getSnapshot(); assert.equal(continuation.status, 'continue-required');
        assert.equal(physical(path).version, version);
        assert.equal(await owner.continueUpgrade(continuation), true);
        const row = ready(owner).rows.find(row => row.account.id === 'bank'); assert.ok(row);
        assert.equal(row.account.name, 'Renamed'); assert.equal(row.bankRevision, 1);
        assert.deepEqual(row.paymentModes, bank().paymentModes);
      } finally { assert.equal(await owner.close(), true); }
      assert.equal(physical(path).records.bank_lifecycle_operations.length, 1);
    }));
  }
}

test('M03 prepared create and Bank lifecycle cancel clear only the verified intent, never advance automatically', async () => fixture(async (path, open) => {
  await prepare(open, 5, 'prepared', 'bank-lifecycle');
  const first = createIsolatedAccountUpgradeOrchestrator(open);
  assert.equal(await first.initialize(), true);
  assert.equal(await first.recover('cancel', pending(first, 5, 'bank-lifecycle', 'prepared')), true);
  assert.equal(first.getSnapshot().status, 'continue-required');
  assert.equal(await first.close(), true);
  const db = createGuardedSharedV5AccountDatabase(open);
  try { await db.initialize(); await seed(createSharedV5AccountJournal(db), cash(), 'prepared'); } finally { await db.close(); }
  const before = physical(path), second = createIsolatedAccountUpgradeOrchestrator(open);
  try {
    assert.equal(await second.initialize(), true);
    assert.equal(await second.recover('cancel', pending(second, 5, 'create', 'prepared')), true);
    const after = physical(path); preserved(before, after); assert.equal(after.version, 5);
    assert.deepEqual(after.records.pending_account_create, []);
    assert.equal(await second.continueUpgrade(second.getSnapshot()), true);
    assert.equal(ready(second).rows.length, 2);
  } finally { assert.equal(await second.close(), true); }
}));

for (const invalid of ['v1','nonempty-v0','newer','negative','schema-drift'] as const) {
  test('M05 rejects ' + invalid + ' without changing its schema or records', async () => fixture(async (path, open, stats) => {
    if (invalid === 'v1') {
      const db = createSqliteDatabase(open, INITIAL_MIGRATIONS);
      try { await db.initialize(); } finally { await db.close(); }
    } else if (invalid === 'schema-drift') {
      await prepare(open, 3, 'acknowledged');
      raw(path, db => db.exec('CREATE TABLE unexpected (id TEXT)'));
    } else raw(path, db => db.exec(invalid === 'nonempty-v0' ? 'CREATE TABLE unexpected (id TEXT)' :
      invalid === 'newer' ? 'PRAGMA user_version=11' : 'PRAGMA user_version=-1'));
    const before = physical(path), owner = createIsolatedAccountUpgradeOrchestrator(open);
    assert.equal(await owner.initialize(), false); assert.equal(owner.getSnapshot().status, 'blocked');
    assert.equal(stats.active, 0); assert.deepEqual(physical(path), before);
    assert.equal(await owner.close(), true);
  }));
}
test('M05 exact migration source is checked again after discovery, not accepted as another version', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 3, 'acknowledged');
  const before = physical(path), triggerOpen = stats.opens + 3; // probe, exact V3, then checkpoint
  faults.open = (db, ordinal) => { if (ordinal === triggerOpen) db.exec('PRAGMA user_version=4'); };
  const owner = createIsolatedAccountUpgradeOrchestrator(open);
  assert.equal(await owner.initialize(), false); assert.equal(owner.getSnapshot().status, 'blocked');
  assert.equal(stats.active, 0);
  const after = physical(path); assert.equal(after.version, 4); assert.deepEqual(after.objects, before.objects);
  assert.deepEqual(after.records, before.records);
  assert.equal(await owner.close(), true);
}));
for (const cut of ['before-ddl','after-ddl','version'] as const) {
  test('M06 V6->V7 ' + cut + ' rollback leaves V6 intact and explicit inspect/Continue retries', async () => fixture(async (path, open, stats, faults) => {
    await prepare(open, 6, 'acknowledged');
    const before = physical(path);
    const fail = (sql: string) => {
      if (cut === 'version' ? sql === 'PRAGMA user_version = 7' : sql.includes('CREATE TABLE credit_card_outstanding_metadata')) throw new Error('synthetic fault');
    };
    if (cut === 'before-ddl') faults.beforeExec = fail; else faults.afterExec = fail;
    const owner = createIsolatedAccountUpgradeOrchestrator(open);
    try {
      assert.equal(await owner.initialize(), false);
      const failed = owner.getSnapshot(); assert.equal(failed.status, 'inspection-required');
      assert.equal(stats.active, 0); assert.deepEqual(physical(path), before);
      faults.beforeExec = undefined; faults.afterExec = undefined;
      assert.equal(await owner.inspect(failed), true);
      const continuation = owner.getSnapshot(); assert.equal(continuation.status, 'continue-required');
      assert.deepEqual(physical(path), before);
      assert.equal(await owner.continueUpgrade(continuation), true);
      assert.equal(ready(owner).rows.length, 3);
    } finally { assert.equal(await owner.close(), true); }
    preserved(before, physical(path));
  }));
}

test('M06 a later checkpoint fault preserves the previously committed adjacent checkpoint', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 3, 'acknowledged'); const before = physical(path);
  faults.afterExec = sql => { if (sql === 'PRAGMA user_version = 5') throw new Error('fault'); };
  const owner = createIsolatedAccountUpgradeOrchestrator(open);
  assert.equal(await owner.initialize(), false); assert.equal(owner.getSnapshot().status, 'inspection-required');
  assert.equal(stats.active, 0);
  const after = physical(path); assert.equal(after.version, 4); preserved(before, after);
  assert.equal(await owner.close(), true);
  faults.afterExec = undefined;
  const next = createIsolatedAccountUpgradeOrchestrator(open);
  assert.equal(await next.initialize(), true); assert.equal(ready(next).rows.length, 3);
  assert.equal(await next.close(), true); preserved(before, physical(path));
}));
for (const failure of ['open','close','rollback','lost-commit-response'] as const) {
  test('M06/M07 ' + failure + ' uncertainty terminal-blocks the owner and its same capability', async () => fixture(async (path, open, stats, faults) => {
    await prepare(open, 3, 'acknowledged');
    let migrating = false;
    const owner = createIsolatedAccountUpgradeOrchestrator(open);
    const stop = owner.subscribe(() => { if (owner.getSnapshot().status === 'migrating') migrating = true; });
    if (failure === 'open') faults.open = () => { throw new Error('ambiguous open'); };
    else if (failure === 'close') faults.beforeClose = () => { throw new Error('ambiguous close'); };
    else if (failure === 'rollback') {
      faults.beforeExec = sql => { if (migrating && (sql === 'ROLLBACK' || sql === 'PRAGMA user_version = 4')) throw new Error('rollback fault'); };
    } else faults.afterExec = sql => { if (migrating && sql === 'COMMIT') throw new Error('lost commit response'); };
    assert.equal(await owner.initialize(), false); stop();
    const terminal = owner.getSnapshot(); assert.equal(terminal.status, 'terminal');
    const opens = stats.opens;
    assert.equal(await owner.initialize(), false); assert.equal(await owner.inspect(terminal), false);
    assert.equal(await owner.continueUpgrade(terminal), false); assert.equal(await owner.close(), false);
    assert.equal(await createIsolatedAccountUpgradeOrchestrator(open).initialize(), false);
    assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
    if (failure === 'lost-commit-response') { assert.equal(stats.active, 0); assert.equal(physical(path).version, 4); }
  }));
}

for (const phase of ['prepared','committed','acknowledged'] as const) {
  test('M08 existing populated V10 ' + phase + ' opens exact owner and never a migration-only fixture', async () => fixture(async (path, open, stats) => {
    await prepare(open, 10, phase);
    const before = physical(path), owner = createIsolatedAccountUpgradeOrchestrator(open), observed = checkpoints(owner);
    try {
      assert.equal(await owner.initialize(), true);
      if (phase !== 'acknowledged') {
        let state = pending(owner, 10, 'create', phase);
        if (phase === 'prepared') {
          assert.equal(await owner.recover('resume', state), true);
          state = pending(owner, 10, 'create', 'committed');
        }
        assert.equal(await owner.recover('acknowledge', state), true);
      }
      const row = ready(owner).rows.find(row => row.account.type === 'investment'); assert.ok(row?.investmentTerms);
      assert.equal(row.balance.minorUnits, 10000025); assert.equal(row.investmentTerms.terms.tenureMonths, 36);
      assert.deepEqual(observed.steps, []); assert.equal(stats.peak, 1);
    } finally { observed.stop(); assert.equal(await owner.close(), true); }
    const after = physical(path); assert.equal(after.version, 10);
    if (phase === 'acknowledged') assert.deepEqual(after, before);
  }));
}

for (const invalid of ['ledger-amount','both-lanes','slot-evidence'] as const) {
  test('M05 exact schema with ' + invalid + ' corruption never grants recovery or migration', async () => fixture(async (path, open, stats) => {
    await prepare(open, 5, 'prepared', invalid === 'both-lanes' ? 'bank-lifecycle' : 'create');
    const prior = physical(path);
    raw(path, db => {
      if (invalid === 'ledger-amount') db.exec("UPDATE ledger_entries SET minor_units=1 WHERE account_id='preserved'");
      else if (invalid === 'slot-evidence') db.exec("UPDATE pending_account_create SET canonical_payload='{}'");
      else {
        const guard = 'pending_create_v5_insert_guard';
        const ddl = db.prepare("SELECT sql FROM sqlite_schema WHERE name=?").get(guard)?.sql;
        assert.equal(typeof ddl, 'string');
        const snapshot = captureBasicSharedCreateSnapshot(cash());
        db.exec('DROP TRIGGER ' + guard);
        db.prepare("INSERT INTO pending_account_create VALUES (1,2,'cash',?,?,1,?,'prepared',NULL)")
          .run(snapshot.command.operationKey, snapshot.json, snapshot.canonicalPayload);
        db.exec(String(ddl));
      }
    });
    const before = physical(path); assert.deepEqual(before.objects, prior.objects);
    const owner = createIsolatedAccountUpgradeOrchestrator(open);
    assert.equal(await owner.initialize(), false);
    const observed = owner.getSnapshot();
    assert.ok(observed.status === 'inspection-required' || observed.status === 'blocked');
    assert.equal(await owner.recover('resume', observed), false);
    assert.equal(await owner.continueUpgrade(observed), false);
    assert.equal(stats.active, 0); assert.deepEqual(physical(path), before);
    assert.equal(await owner.close(), true);
  }));
}

test('M08 populated V10 preserves all six groups, both Card formats and currency separation on exact reopen', async () => fixture(async (path, open, stats) => {
  await prepare(open, 6, 'acknowledged'); // retained v3 Card receipt
  const upgrading = createIsolatedAccountUpgradeOrchestrator(open);
  assert.equal(await upgrading.initialize(), true);
  assert.equal(await upgrading.close(), true);
  const journal = createIsolatedSharedV10AccountOwner(open);
  try {
    await journal.initialize();
    for (const command of [card(), wallet(), loan(), investment(), investment('usd', 'USD'), investment('zero', 'INR', true)]) {
      await seed(journal, command, 'acknowledged');
    }
  } finally { await journal.close(); }
  const before = physical(path), owner = createIsolatedAccountUpgradeOrchestrator(open), observed = checkpoints(owner);
  assert.equal(await owner.initialize(), true);
  const rows = ready(owner).rows;
  assert.deepEqual([...new Set(rows.map(row => row.account.type))].sort(), ['bank','cash','credit-card','investment','loan','wallet']);
  assert.equal(rows.length, 9);
  assert.equal(rows.find(row => row.account.id === 'legacy')?.cardMetadata?.availableLimit.amount.minorUnits, 90000);
  assert.equal(rows.find(row => row.account.id === 'card')?.balance.minorUnits, -750000);
  assert.equal(rows.find(row => row.account.id === 'loan')?.balance.minorUnits, -4926999);
  assert.deepEqual(rows.find(row => row.account.id === 'usd')?.balance, { currency: 'USD', minorUnits: 10000025 });
  assert.equal(rows.find(row => row.account.id === 'zero')?.balance.minorUnits, 0);
  assert.deepEqual(observed.steps, []); observed.stop();
  assert.equal(await owner.close(), true); assert.deepEqual(physical(path), before); assert.equal(stats.peak, 1);
}));

for (const phase of ['prepared','committed'] as const) {
  test('M08 V10 Bank ' + phase + ' recovery never opens a migration fixture', async () => fixture(async (path, open) => {
    await prepare(open, 10, phase, 'bank-lifecycle');
    const owner = createIsolatedAccountUpgradeOrchestrator(open), observed = checkpoints(owner);
    try {
      assert.equal(await owner.initialize(), true);
      let state = pending(owner, 10, 'bank-lifecycle', phase);
      if (phase === 'prepared') {
        assert.equal(await owner.recover('resume', state), true);
        state = pending(owner, 10, 'bank-lifecycle', 'committed');
      }
      assert.equal(await owner.recover('acknowledge', state), true);
      assert.equal(ready(owner).rows.find(row => row.account.id === 'bank')?.account.name, 'Renamed');
      assert.deepEqual(observed.steps, []);
    } finally { observed.stop(); assert.equal(await owner.close(), true); }
    assert.equal(physical(path).version, 10);
  }));
}

// A version bump is not a durable checkpoint until its exact postflight and
// the containing transaction complete. Exercise every supported source.
for (const from of [0,2,3,4,5,6,7,8,9] as const) {
  test('M06 V' + from + ' checkpoint postflight failure rolls back schema and original rows', async () => fixture(async (path, open, stats, faults) => {
    if (from === 0) raw(path, () => {});
    else await prepare(open, from, 'acknowledged');
    const before = physical(path);
    const target = from === 0 || from === 2 ? 3 : from + 1;
    let bumped = false, faulted = false;
    faults.afterExec = sql => { if (sql === 'PRAGMA user_version = ' + target) bumped = true; };
    faults.beforeAll = sql => {
      if (bumped && sql === 'PRAGMA quick_check') { faulted = true; throw new Error('synthetic postflight read failure'); }
    };
    const owner = createIsolatedAccountUpgradeOrchestrator(open);
    try {
      assert.equal(await owner.initialize(), false);
      assert.equal(faulted, true);
      const failure = owner.getSnapshot(); assert.equal(failure.status, 'inspection-required');
      assert.equal(stats.active, 0); assert.deepEqual(physical(path), before);
      assert.equal(await owner.continueUpgrade(failure), false);
      faults.afterExec = undefined; faults.beforeAll = undefined;
      assert.equal(await owner.inspect(failure), true);
      const continuation = owner.getSnapshot();
      assert.equal(continuation.status, 'continue-required'); assert.equal(continuation.version, from);
      assert.deepEqual(physical(path), before);
      assert.equal(await owner.continueUpgrade(continuation), true);
      assert.equal(ready(owner).rows.length, from === 0 ? 0 : from === 2 ? 2 : 3);
      assert.equal(stats.peak, 1);
    } finally { assert.equal(await owner.close(), true); }
    const after = physical(path); assert.equal(after.version, 10); preserved(before, after);
  }));
}

test('M06 actual competing SQLite writer lock stops upgrade until explicit inspection and continuation', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 3, 'acknowledged');
  const before = physical(path), owner = createIsolatedAccountUpgradeOrchestrator(open);
  // This deliberately separate test connection models contention from an
  // external process; it is not a second admitted orchestrator owner.
  faults.open = db => db.exec('PRAGMA busy_timeout=0');
  const locker = new DatabaseSync(path);
  try {
    locker.exec('BEGIN IMMEDIATE');
    assert.equal(await owner.initialize(), false);
    assert.equal(owner.getSnapshot().status, 'inspection-required');
    assert.equal(stats.active, 0);
    assert.equal(await owner.continueUpgrade(owner.getSnapshot()), false);
    locker.exec('ROLLBACK');
  } finally { locker.close(); }
  try {
    assert.deepEqual(physical(path), before);
    assert.equal(await owner.inspect(owner.getSnapshot()), true);
    assert.equal(owner.getSnapshot().status, 'continue-required');
    assert.deepEqual(physical(path), before);
    assert.equal(await owner.continueUpgrade(owner.getSnapshot()), true);
    assert.equal(ready(owner).rows.length, 3);
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await owner.close(), true); }
  preserved(before, physical(path));
}));

for (const lane of ['create','bank-lifecycle'] as const) {
  for (const phase of ['prepared','committed'] as const) {
    test('M06 V9 ' + lane + ' ' + phase + ' interrupted recovery is rolled back and re-inspected before an explicit action', async () => fixture(async (path, open, stats, faults) => {
      await prepare(open, 9, phase, lane);
      const before = physical(path), owner = createIsolatedAccountUpgradeOrchestrator(open);
      const table = lane === 'create' ? 'pending_account_create' : 'pending_bank_lifecycle';
      const action = phase === 'prepared' ? 'resume' : 'acknowledge';
      let faulted = false;
      try {
        assert.equal(await owner.initialize(), true);
        const old = pending(owner, 9, lane, phase);
        faults.afterRun = sql => {
          if (sql.startsWith(phase === 'prepared' ? 'UPDATE ' + table + ' SET phase=' : 'DELETE FROM ' + table)) {
            faulted = true; throw new Error('synthetic recovery response lost before commit');
          }
        };
        assert.equal(await owner.recover(action, old), false);
        assert.equal(faulted, true);
        const failure = owner.getSnapshot(); assert.equal(failure.status, 'inspection-required');
        assert.equal(stats.active, 0); assert.deepEqual(physical(path), before);
        assert.equal(await owner.recover(action, old), false);
        assert.equal(await owner.continueUpgrade(failure), false);
        faults.afterRun = undefined;
        assert.equal(await owner.inspect(failure), true);
        let current = pending(owner, 9, lane, phase);
        assert.deepEqual(current.pending, old.pending);
        assert.equal(await owner.recover(action, old), false);
        if (phase === 'prepared') {
          assert.equal(await owner.recover('resume', current), true);
          current = pending(owner, 9, lane, 'committed');
        }
        assert.equal(await owner.recover('acknowledge', current), true);
        const continuation = owner.getSnapshot(); assert.equal(continuation.status, 'continue-required');
        assert.equal(physical(path).version, 9);
        assert.equal(await owner.continueUpgrade(continuation), true);
        assert.equal(ready(owner).rows.length, 3);
        assert.equal(stats.peak, 1);
      } finally { assert.equal(await owner.close(), true); }
      const after = physical(path); assert.equal(after.version, 10);
      assert.deepEqual(after.records.pending_account_create, []);
      assert.deepEqual(after.records.pending_bank_lifecycle, []);
      assert.equal(after.records.account_create_operations.length, 3);
      assert.equal(after.records.bank_lifecycle_operations.length, lane === 'bank-lifecycle' ? 1 : 0);
    }));
  }
}

type Composition = ReturnType<typeof createIsolatedV10AccountComposition>;
function integrated(root: Composition) {
  const view = root.getSnapshot(); assert.equal(view.status, 'runtime');
  assert.equal(view.runtime.getSnapshot(), view.value);
  return view;
}

test('one guarded V10 composition migrates populated V3 through checkpoints and reopens after process restart', async () => fixture(async (path, rawOpen, stats) => {
  await prepare(rawOpen, 3, 'acknowledged');
  const before = physical(path);
  const runtime = {};
  let ownedOpen!: Open;
  const root = createIsolatedV10AccountComposition(() => ownedOpen());
  ownedOpen = createProcessExclusiveConnectionOpener(rawOpen, { runtime, version: 'v10', owner: root });
  assert.equal(await root.initialize(), true);
  assert.equal(integrated(root).value.rows?.length, 3);
  assert.equal(stats.peak, 1);
  assert.equal(await root.close(), true);
  assert.equal(stats.active, 0);
  assert.throws(() => createProcessExclusiveConnectionOpener(rawOpen, { runtime, version: 'v10', owner: {} }));
  const after = physical(path);
  assert.equal(after.version, 10);
  preserved(before, after);

  // A new runtime represents the required complete process restart.
  const restartedRuntime = {};
  let restartedOpen!: Open;
  const restarted = createIsolatedV10AccountComposition(() => restartedOpen());
  restartedOpen = createProcessExclusiveConnectionOpener(rawOpen, { runtime: restartedRuntime, version: 'v10', owner: restarted });
  assert.equal(await restarted.initialize(), true);
  assert.equal(integrated(restarted).value.rows?.length, 3);
  assert.equal(await restarted.close(), true);
  assert.equal(stats.active, 0);
  assert.equal(stats.peak, 1);
}));

test('C8c1 V3 upgrade hands one verified V10 connection to the runtime, with private lifecycle and stable identity', async () => fixture(async (path, open, stats) => {
  await prepare(open, 3, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open);
  const second = createIsolatedAccountUpgradeOrchestrator(open);
  assert.equal(await root.initialize(), true);
  const first = integrated(root), runtime = first.runtime, opens = stats.opens;
  assert.equal(first.value.status, 'ready'); assert.equal(first.value.rows?.length, 3);
  for (const key of ['initialize', 'close', 'manageBank', 'stage', 'commit', 'database']) assert.equal(Object.hasOwn(runtime, key), false);
  assert.equal(await second.initialize(), false);
  assert.equal(await root.initialize(), false);
  assert.equal(await root.continueUpgrade(first), false);
  assert.equal(await runtime.refresh(), true);
  assert.equal(integrated(root).runtime, runtime);
  assert.ok(integrated(root).value.revision > first.value.revision);
  assert.equal(await runtime.readHistory('cash', first.value.revision), null);
  assert.ok(await runtime.readHistory('cash', integrated(root).value.revision));
  assert.equal(stats.opens, opens); assert.equal(stats.active, 1); assert.equal(stats.peak, 1);
  assert.equal(await root.close(), true);
  assert.equal(stats.active, 0);
  assert.equal(await runtime.refresh(), false);
  assert.equal(await runtime.readHistory('cash', first.value.revision), null);
  assert.equal(await root.initialize(), false);
  assert.equal(await second.initialize(), true); assert.equal(await second.close(), true);
  const after = physical(path); assert.equal(after.version, 10); preserved(before, after);
}));

test('C8c1 old-version pending Save exposes no runtime before exact recovery and explicit Continue', async () => fixture(async (path, open, stats) => {
  await prepare(open, 3, 'prepared');
  const root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  const prepared = root.getSnapshot(); assert.equal(prepared.status, 'recovery'); assert.equal(prepared.version, 3);
  assert.equal(Object.hasOwn(prepared, 'runtime'), false);
  assert.equal(await root.continueUpgrade(prepared), false);
  assert.equal(await root.recover('resume', prepared), true);
  const committed = root.getSnapshot(); assert.equal(committed.status, 'recovery'); assert.equal(committed.pending.state.status, 'committed');
  assert.equal(await root.recover('acknowledge', committed), true);
  const continuation = root.getSnapshot(); assert.equal(continuation.status, 'continue-required'); assert.equal(continuation.version, 3);
  assert.equal(physical(path).version, 3); assert.equal(stats.active, 0);
  assert.equal(await root.continueUpgrade(continuation), true);
  const ready = integrated(root); assert.equal(ready.value.status, 'ready'); assert.equal(ready.value.rows?.length, 3);
  assert.equal(await root.recover('resume', prepared), false);
  assert.equal(stats.peak, 1); assert.equal(await root.close(), true);
}));

for (const lane of ['create', 'bank-lifecycle'] as const) {
  for (const phase of ['prepared', 'committed'] as const) {
    test('C8c1 exact V10 ' + lane + ' ' + phase + ' opens one runtime with the retained recovery lane', async () => fixture(async (path, open, stats) => {
      await prepare(open, 10, phase, lane);
      const before = physical(path), root = createIsolatedV10AccountComposition(open), opened = stats.opens;
      assert.equal(await root.initialize(), true);
      const initial = integrated(root), runtime = initial.runtime;
      assert.equal(initial.value.status, 'recovering');
      assert.equal(stats.opens - opened, 2); // probe, then exact V10 repository
      assert.equal(runtime.getSnapshot().rows, null);
      assert.equal(runtime.getOverview({ ...defaultCurrencyPreferences() }), null);
      assert.equal(runtime.attachEditor(() => { throw Error('No editor while recovering'); }), null);
      assert.equal(await runtime.refresh(), false);
      assert.equal(await root.recover('resume', initial), false);
      if (lane === 'create') {
        let pending = initial.value.recovery; assert.ok(pending); assert.equal(pending.status, phase);
        if (phase === 'prepared') { assert.equal(await runtime.recover('resume', pending), true);
          pending = integrated(root).value.recovery; assert.ok(pending); assert.equal(pending.status, 'committed'); }
        assert.equal(await runtime.recover('acknowledge', pending), true);
      } else {
        let pending = initial.value.bankRecovery; assert.ok(pending); assert.equal(pending.status, phase);
        if (phase === 'prepared') { assert.equal(await runtime.recoverBank('resume', pending), true);
          pending = integrated(root).value.bankRecovery; assert.ok(pending); assert.equal(pending.status, 'committed'); }
        assert.equal(await runtime.recoverBank('acknowledge', pending), true);
      }
      const ready = integrated(root); assert.equal(ready.runtime, runtime); assert.equal(ready.value.status, 'ready');
      assert.equal(ready.value.rows?.length, 3);
      assert.equal(stats.opens - opened, 2); assert.equal(stats.peak, 1);
      assert.equal(await root.close(), true);
      const after = physical(path); assert.equal(after.version, 10);
      assert.deepEqual(after.objects, before.objects);
      assert.deepEqual(after.records.pending_account_create, []); assert.deepEqual(after.records.pending_bank_lifecycle, []);
    }));
  }
}

test('C8c1 close refuses while a history read is in flight; retired runtime cannot reopen its manager', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  const { runtime, value } = integrated(root);
  let release = () => {}, notify = () => {};
  const wait = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { notify = resolve; });
  let first = true;
  faults.awaitAll = async () => { if (first) { first = false; notify(); await wait; } };
  const read = runtime.readHistory('investment', value.revision);
  try {
    await entered;
    assert.equal(await root.close(), false); assert.equal(stats.active, 1);
  } finally { release(); }
  assert.ok(await read);
  const opens = stats.opens;
  assert.equal(await root.close(), true);
  assert.equal(await runtime.readHistory('investment', value.revision), null);
  assert.equal(await runtime.refresh(), false); assert.equal(stats.opens, opens); assert.equal(stats.active, 0);
}));

test('C8c1 terminal close failure retires public V10 runtime and keeps the capability reserved', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  const { runtime, value } = integrated(root), opens = stats.opens;
  faults.beforeClose = () => { throw Error('synthetic ambiguous close'); };
  assert.equal(await root.close(), false); assert.equal(root.getSnapshot().status, 'terminal');
  assert.equal(await runtime.refresh(), false);
  assert.equal(runtime.attachEditor(() => { throw Error('Retired'); }), null);
  assert.equal(await runtime.readHistory('investment', value.revision), null);
  assert.equal(await createIsolatedV10AccountComposition(open).initialize(), false);
  assert.equal(await createIsolatedAccountUpgradeOrchestrator(open).initialize(), false);
  assert.equal(stats.opens, opens);
}));

// C8c2 presentation and dispatch exercise the actual exclusive owner, not
// fabricated new commands. All amounts and dates are retained synthetic facts.
const recoveryDescriptions = [
  [2, 'Cash: cash | INR 100.00 | 2026-12-09'],
  [3, 'Cash: cash | INR 100.00 | 2026-12-09'],
  [6, 'Credit Card: legacy | INR 25.67 confirmed outstanding debt | 2026-12-09'],
  [7, 'Credit Card: card | INR 7500.00 confirmed outstanding debt | 2026-12-09'],
  [8, 'Wallet: wallet | INR 25.67 recorded opening balance | 2026-12-09'],
  [9, 'Loan: loan | INR 49269.99 recorded outstanding principal | 2026-12-09'],
  [10, 'Investment: investment | INR 100000.25 recorded position | 2026-12-09'],
] as const;
for (const [version, description] of recoveryDescriptions) {
  for (const phase of ['prepared', 'committed'] as const) {
    test('U02 V' + version + ' ' + phase + ' group-aware recovery preserves exact terms and phase actions', async () => fixture(async (path, open, stats) => {
      await prepare(open, version, phase);
      const root = createIsolatedV10AccountComposition(open);
      let feedback = 0, focused = true;
      const tap = () => { feedback++; };
      const dispatch = (action: IntegratedAccountAction, shown = root.getSnapshot()) =>
        dispatchIntegratedAccountAction(root, shown, action, () => focused, tap);
      assert.equal(getIntegratedAccountStatus(root.getSnapshot()).rootAction?.action, 'initialize');
      const init = dispatch('initialize'); assert.ok(init); assert.equal(await init, true);
      try {
        const original = root.getSnapshot(), view = getIntegratedAccountStatus(original), pending = view.recovery; assert.ok(pending);
        assert.equal(view.entryAllowed, false); assert.equal(view.rootAction, null);
        assert.equal(pending.status, phase); assert.equal(pending.blocked, false);
        assert.ok(pending.message.includes(description), pending.message);
        assert.equal(pending.message.includes('create:'), false);
        assert.equal(pending.message.includes('opening:'), false);
        assert.equal(canRecoverAccount(pending, 'resume'), phase === 'prepared');
        assert.equal(canRecoverAccount(pending, 'cancel'), phase === 'prepared');
        assert.equal(canRecoverAccount(pending, 'acknowledge'), phase === 'committed');
        assert.equal(dispatch('continue-upgrade'), null);
        assert.equal(dispatch(phase === 'prepared' ? 'acknowledge' : 'cancel'), null);
        focused = false; assert.equal(dispatch('inspect'), null); focused = true;
        assert.equal(feedback, 1);
        const inspection = dispatch('inspect', original); assert.ok(inspection);
        assert.equal(dispatch('inspect', original), null); assert.equal(await inspection, true);
        assert.equal(dispatch('resume', original), null); assert.equal(feedback, 2);
        if (phase === 'prepared') {
          const resume = dispatch('resume'); assert.ok(resume); assert.equal(await resume, true);
          const committed = getIntegratedAccountStatus(root.getSnapshot()).recovery; assert.ok(committed);
          assert.equal(committed.status, 'committed'); assert.ok(committed.message.includes(description));
        }
        const ack = dispatch('acknowledge'); assert.ok(ack); assert.equal(await ack, true);
        if (version !== 10) {
          const continuation = getIntegratedAccountStatus(root.getSnapshot());
          assert.equal(continuation.rootAction?.action, 'continue-upgrade');
          assert.equal(continuation.entryAllowed, false); assert.equal(physical(path).version, version);
          const advance = dispatch('continue-upgrade'); assert.ok(advance); assert.equal(await advance, true);
        }
        assert.equal(getIntegratedAccountStatus(root.getSnapshot()).entryAllowed, true);
        assert.equal(dispatch('acknowledge'), null); assert.equal(stats.peak, 1);
      } finally { assert.equal(await root.close(), true); }
    }));
  }
}
for (const version of [5, 10] as const) {
  for (const phase of ['prepared', 'committed'] as const) {
    test('U02 V' + version + ' Bank lifecycle ' + phase + ' dispatches only its verified lane', async () => fixture(async (path, open) => {
      await prepare(open, version, phase, 'bank-lifecycle');
      const root = createIsolatedV10AccountComposition(open);
      assert.equal(await root.initialize(), true);
      try {
        const view = root.getSnapshot(), presentation = getIntegratedAccountStatus(view).recovery; assert.ok(presentation);
        assert.equal(presentation.lane, 'bank'); assert.equal(presentation.status, phase);
        assert.ok(presentation.message.includes('Rename Bank to "Renamed"'));
        let taps = 0;
        const dispatch = (action: IntegratedAccountAction) =>
          dispatchIntegratedAccountAction(root, root.getSnapshot(), action, () => true, () => { taps++; });
        if (phase === 'prepared') {
          assert.equal(dispatch('acknowledge'), null);
          assert.equal(await dispatch('resume'), true);
        }
        assert.equal(await dispatch('acknowledge'), true);
        assert.equal(taps, phase === 'prepared' ? 2 : 1);
        if (version === 5) {
          assert.equal(physical(path).version, 5);
          assert.equal(getIntegratedAccountStatus(root.getSnapshot()).rootAction?.action, 'continue-upgrade');
          assert.equal(await dispatch('continue-upgrade'), true);
        }
        assert.equal(integrated(root).value.rows?.find(row => row.account.id === 'bank')?.account.name, 'Renamed');
      } finally { assert.equal(await root.close(), true); }
    }));
  }
}
test('U02 signed Bank opening and zero Investment preserve exact retained semantics and cancel is not a Save', async () => fixture(async (path, open) => {
  const migration = createGuardedInvestmentFixtureDatabase(open);
  try { await migration.initialize(); } finally { await migration.close(); }
  const journal = createIsolatedSharedV10AccountOwner(open);
  await journal.initialize(); await seed(journal, bank(), 'prepared'); await journal.close();
  const root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  const bankView = getIntegratedAccountStatus(root.getSnapshot()).recovery; assert.ok(bankView);
  assert.ok(bankView.message.includes('Bank: bank | INR -12.34 | 2026-12-09'));
  assert.equal(await dispatchIntegratedAccountAction(root, root.getSnapshot(), 'cancel', () => true, () => {}), true);
  assert.deepEqual(integrated(root).value.rows, []); assert.equal(await root.close(), true);
  await journal.initialize(); await seed(journal, investment('zero', 'INR', true), 'prepared'); await journal.close();
  const next = createIsolatedV10AccountComposition(open);
  assert.equal(await next.initialize(), true);
  const zero = getIntegratedAccountStatus(next.getSnapshot()).recovery; assert.ok(zero);
  assert.ok(zero.message.includes('INR 0.00 recorded position'));
  assert.ok(zero.message.includes('Tenure: Not entered'));
  assert.equal(await dispatchIntegratedAccountAction(next, next.getSnapshot(), 'cancel', () => true, () => {}), true);
  assert.deepEqual(integrated(next).value.rows, []); assert.equal(await next.close(), true);
  const after = physical(path);
  assert.deepEqual(after.records.accounts, []);
  assert.deepEqual(after.records.ledger_events, []);
  assert.deepEqual(after.records.account_create_operations, []);
}));
test('U02 status projection blocks intermediate, terminal, stale, conflicting and editor-owned views', async () => fixture(async (path, open) => {
  const root = createIsolatedV10AccountComposition(open);
  const actions = ['initialize','continue-upgrade','inspect-storage','inspect','resume','cancel','acknowledge'] as const;
  const unavailable: IntegratedV10Snapshot[] = [
    { status: 'probing', version: null }, { status: 'validating', version: 3 },
    { status: 'migrating', version: 3, target: 4 }, { status: 'blocked', version: 3 },
    { status: 'terminal', version: 10 }, { status: 'closed', version: null },
    { status: 'ready', version: 10, rows: [] },
  ];
  for (const view of unavailable) {
    const presentation = getIntegratedAccountStatus(view);
    assert.equal(presentation.entryAllowed, false); assert.equal(presentation.rootAction, null);
    for (const action of actions) assert.equal(dispatchIntegratedAccountAction(root, view, action, () => true, () => { throw Error('Stale'); }), null);
  }
  assert.equal(await root.initialize(), true);
  const { runtime, value } = integrated(root);
  type View = typeof value;
  function synthetic(patch: Partial<View>, stale = false): IntegratedV10Snapshot {
    const next: View = Object.freeze({ ...value, ...patch });
    return { status: 'runtime', version: 10, value: next, runtime: { ...runtime, getSnapshot: () => stale ? value : next } };
  }
  const unknown = getIntegratedAccountStatus(synthetic({ status: 'recovering', recovery: { status: 'unknown' } })).recovery; assert.ok(unknown);
  assert.equal(canRecoverAccount(unknown, 'inspect'), true);
  for (const action of ['resume','cancel','acknowledge'] as const) assert.equal(canRecoverAccount(unknown, action), false);
  const conflict = getIntegratedAccountStatus(synthetic({ status: 'recovering', recovery: { status: 'unknown' }, bankRecovery: { status: 'unknown' } })).recovery;
  assert.equal(conflict?.lane, 'conflict'); assert.ok(conflict?.blocked);
  const editor = { id: 1, attached: true, status: 'recovery-required' as const };
  for (const patch of [{ busy: true }, { editor }]) {
    const blocked = getIntegratedAccountStatus(synthetic({ status: 'recovering', recovery: { status: 'unknown' }, ...patch })).recovery;
    assert.ok(blocked?.blocked);
  }
  const badLoan = loan();
  const invalid = getIntegratedAccountStatus(synthetic({ status: 'recovering',
    recovery: { status: 'prepared', command: { ...badLoan, confirmation: { ...badLoan.confirmation, confirmationKey: 'invalid' } } } }));
  assert.equal(invalid.recovery?.lane, 'conflict'); assert.ok(invalid.recovery?.blocked);
  assert.equal(getIntegratedAccountStatus(synthetic({ busy: true })).entryAllowed, false);
  assert.equal(getIntegratedAccountStatus(synthetic({ busy: true }, true)).entryAllowed, false);
  assert.equal(getIntegratedAccountStatus(root.getSnapshot()).entryAllowed, true);
  assert.equal(await root.close(), true);
}));

test('C8c3a one screen adapter uses exact V10 runtime and revision-bound entry tickets', async () => fixture(async (path, open, stats) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open);
  const adapter = createIntegratedAccountScreenAdapter(root), focused = () => true;
  const idle = adapter.getSnapshot(), prefs = defaultCurrencyPreferences();
  assert.equal(adapter.getRuntime(idle), null);
  assert.equal(adapter.captureEntry(idle, { kind: 'add' }, focused), null);
  assert.equal(adapter.getOverview(idle, prefs), null);
  assert.equal(await root.initialize(), true);
  try {
    const shown = integrated(root), opens = stats.opens;
    const editorRuntime: V10Runtime | null = adapter.getRuntime(shown);
    assert.equal(editorRuntime, shown.runtime);
    assert.ok(adapter.getOverview(shown, prefs));
    for (const key of ['close', 'initialize', 'stage', 'commit', 'database', 'manageBank'])
      assert.equal(Object.hasOwn(adapter, key), false);
    const add = adapter.captureEntry(shown, { kind: 'add' }, focused);
    const manage = adapter.captureEntry(shown, { kind: 'manage' }, focused);
    const detail = adapter.captureEntry(shown, { kind: 'detail', source: 'saved', accountId: 'investment' }, focused);
    assert.ok(add); assert.ok(manage); assert.ok(detail);
    assert.ok(Object.isFrozen(detail)); assert.ok(Object.isFrozen(detail.target));
    assert.equal(detail.snapshot.runtime, editorRuntime);
    for (const entry of [add, manage, detail]) assert.equal(adapter.isEntryCurrent(entry, focused), true);
    assert.equal(adapter.captureEntry(shown, { kind: 'detail', source: 'sample', accountId: 'investment' }, focused), null);
    assert.equal(adapter.captureEntry(shown, { kind: 'detail', source: 'saved', accountId: 'missing' }, focused), null);
    assert.equal(adapter.captureEntry(shown, { kind: 'add' }, () => false), null);
    assert.equal(adapter.isEntryCurrent(detail, () => false), false);
    assert.equal(await adapter.readDetail(add, () => true, focused), null);
    assert.equal((await adapter.readDetail(detail, entry => entry === detail, focused))?.account.id, 'investment');
    assert.equal(await shown.runtime.refresh(), true);
    const fresh = integrated(root);
    assert.equal(adapter.getRuntime(fresh), editorRuntime);
    assert.ok(fresh.value.revision > shown.value.revision);
    assert.equal(adapter.getRuntime(shown), null);
    assert.equal(adapter.getOverview(shown, prefs), null);
    assert.equal(adapter.getStatus(shown).entryAllowed, false);
    assert.equal(adapter.isEntryCurrent(detail, focused), false);
    assert.equal(await adapter.readDetail(detail, () => true, focused), null);
    assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  assert.equal(adapter.getRuntime(adapter.getSnapshot()), null);
  assert.equal(adapter.captureEntry(adapter.getSnapshot(), { kind: 'manage' }, focused), null);
  assert.deepEqual(physical(path), before);
}));

for (const version of [3, 10] as const) {
  test('C8c3a V' + version + ' retained recovery blocks ordinary screen entry until explicit resolution', async () => fixture(async (path, open) => {
    await prepare(open, version, 'prepared');
    const root = createIsolatedV10AccountComposition(open);
    const adapter = createIntegratedAccountScreenAdapter(root), focused = () => true;
    let taps = 0;
    const dispatch = (action: IntegratedAccountAction) => adapter.dispatchRecovery(adapter.getSnapshot(), action, focused, () => { taps++; });
    assert.equal(await dispatch('initialize'), true);
    try {
      const shown = adapter.getSnapshot();
      assert.ok(adapter.getStatus(shown).recovery);
      assert.equal(adapter.getOverview(shown, defaultCurrencyPreferences()), null);
      assert.equal(adapter.captureEntry(shown, { kind: 'add' }, focused), null);
      assert.equal(adapter.captureEntry(shown, { kind: 'manage' }, focused), null);
      assert.equal(adapter.captureEntry(shown, { kind: 'detail', source: 'saved', accountId: 'preserved' }, focused), null);
      assert.equal(await dispatch('cancel'), true);
      if (version === 3) {
        assert.equal(physical(path).version, 3);
        assert.equal(adapter.captureEntry(adapter.getSnapshot(), { kind: 'add' }, focused), null);
        assert.equal(await dispatch('continue-upgrade'), true);
      }
      assert.ok(adapter.captureEntry(adapter.getSnapshot(), { kind: 'add' }, focused));
      assert.equal(adapter.getRuntime(shown), null);
      assert.equal(taps, version === 3 ? 3 : 2);
    } finally { assert.equal(await root.close(), true); }
  }));
}

test('C8c3a existing editor retains the same runtime but blocks every fresh route entry', async () => fixture(async (_path, open) => {
  await prepare(open, 10, 'acknowledged');
  const root = createIsolatedV10AccountComposition(open);
  const adapter = createIntegratedAccountScreenAdapter(root), focused = () => true;
  assert.equal(await root.initialize(), true);
  try {
    const shown = integrated(root), ticket = adapter.captureEntry(shown, { kind: 'add' }, focused);
    assert.ok(ticket);
    const lease = shown.runtime.attachEditor(() => { throw Error('Unused synthetic draft'); });
    assert.ok(lease);
    const editing = integrated(root);
    assert.equal(adapter.getRuntime(editing), shown.runtime);
    assert.equal(adapter.isEntryCurrent(ticket, focused), false);
    assert.equal(adapter.captureEntry(editing, { kind: 'add' }, focused), null);
    assert.equal(adapter.captureEntry(editing, { kind: 'manage' }, focused), null);
    assert.equal(adapter.getOverview(editing, defaultCurrencyPreferences()), null);
    assert.equal(lease.release(), true);
    assert.ok(adapter.captureEntry(integrated(root), { kind: 'add' }, focused));
    assert.equal(adapter.isEntryCurrent(ticket, focused), false);
  } finally { assert.equal(await root.close(), true); }
}));

test('C8c3a stale selection during actual SQLite history read discards the result', async () => fixture(async (_path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const root = createIsolatedV10AccountComposition(open);
  const adapter = createIntegratedAccountScreenAdapter(root);
  assert.equal(await root.initialize(), true);
  const shown = integrated(root);
  let selected: IntegratedAccountEntry | null = adapter.captureEntry(shown, { kind: 'detail', source: 'saved', accountId: 'investment' }, () => true);
  assert.ok(selected);
  const original = selected;
  let release = () => {}, notify = () => {};
  const wait = new Promise<void>(resolve => { release = resolve; });
  const entered = new Promise<void>(resolve => { notify = resolve; });
  let first = true;
  faults.awaitAll = async () => { if (first) { first = false; notify(); await wait; } };
  const read = adapter.readDetail(original, entry => selected === entry, () => true);
  try {
    await entered;
    selected = adapter.captureEntry(shown, { kind: 'detail', source: 'saved', accountId: 'investment' }, () => true);
    assert.ok(selected); assert.notEqual(selected, original);
    assert.equal(stats.active, 1);
  } finally { release(); }
  try {
    assert.equal(await read, null);
    assert.equal((await adapter.readDetail(selected, entry => selected === entry, () => true))?.account.id, 'investment');
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
}));

function overviewHarness(adapter: IntegratedOverviewAdapter) {
  const entries: IntegratedAccountEntry[] = [];
  const gate = createSettingsNavigationGate(), preferences = defaultCurrencyPreferences();
  let focused = true, currencyCurrent = true, feedback = 0, pullRequests = 0;
  const tap = () => { feedback++; }, isFocused = () => focused;
  const render = (shown = adapter.getSnapshot(), refreshing = false) =>
    buildIntegratedAccountOverviewPresentation(adapter, shown, {
      preferences, gate, tap, isFocused, refreshing,
      isCurrencyCurrent: () => currencyCurrent,
      onEntry: entry => entries.push(entry), onPullRefresh: () => { pullRequests++; },
    });
  return { entries, gate, tap, isFocused, render,
    focus: (value: boolean) => { focused = value; if (!value) gate.reset(); },
    currency: (value: boolean) => { currencyCurrent = value; },
    feedback: () => feedback, pullRequests: () => pullRequests };
}

test('C8c3b Account overview uses all six verified groups, separate currencies and guarded saved entry', async () => fixture(async (path, open, stats) => {
  await prepare(open, 10, 'acknowledged');
  const journal = createIsolatedSharedV10AccountOwner(open);
  await journal.initialize();
  try {
    for (const command of [card(), wallet(), loan(), investment('usd', 'USD')]) await seed(journal, command, 'acknowledged');
  } finally { await journal.close(); }
  const before = physical(path), root = createIsolatedV10AccountComposition(open), adapter = createIntegratedAccountScreenAdapter(root);
  const h = overviewHarness(adapter);
  assert.equal(await root.initialize(), true);
  try {
    const shown = integrated(root), view = h.render(shown);
    assert.ok(view.overview);
    assert.deepEqual(view.overview, adapter.getOverview(shown, defaultCurrencyPreferences()));
    assert.deepEqual(view.overview.groups.map(group => group.id), ['cash', 'bank', 'wallet', 'credit-card', 'loan', 'investment']);
    assert.deepEqual(view.overview.summaries.map(summary => summary.currency).sort(), ['INR', 'USD']);
    assert.equal(view.message, null); assert.ok(view.footerNotice);
    assert.equal(view.addDisabled, false); assert.equal(view.onRefresh, undefined);
    assert.equal('preview' in view, false);
    assert.equal('onTogglePreview' in view, false);
    assert.equal('onEnableSynthetic' in view, false);
    assert.ok(view.onPullRefresh); view.onPullRefresh(); assert.equal(h.pullRequests(), 1);
    view.onOpenAccount('missing'); assert.equal(h.entries.length, 0);
    h.focus(false); view.onAdd(); view.onOpenAccount('investment'); assert.equal(h.entries.length, 0);
    h.focus(true); h.currency(false); view.onAdd(); view.onOpenAccount('investment');
    assert.equal(h.entries.length, 0); assert.equal(h.render().overview, null); assert.equal(h.render().addDisabled, true);
    h.currency(true); view.onOpenAccount('investment'); view.onAdd(); view.onOpenAccount('usd');
    assert.equal(h.entries.length, 1);
    assert.deepEqual(h.entries[0].target, { kind: 'detail', source: 'saved', accountId: 'investment' });
    assert.equal(h.entries[0].snapshot, shown); assert.equal(h.feedback(), 1);
    h.gate.reset(); view.onAdd(); assert.equal(h.entries.length, 2);
    assert.equal(h.entries[1].target.kind, 'add'); assert.equal(h.feedback(), 1); // TopBar owns Add feedback.
    assert.equal(await shown.runtime.refresh(), true);
    h.gate.reset(); view.onAdd(); view.onOpenAccount('investment'); assert.equal(h.entries.length, 2);
    assert.equal(h.render(shown).overview, null); assert.equal(h.render(shown).addDisabled, true);
    assert.ok(h.render().overview);
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  assert.deepEqual(physical(path), before);
}));

for (const version of [3, 10] as const) {
  test('C8c3b V' + version + ' Account recovery UI admits only explicit current phase actions', async () => fixture(async (path, open) => {
    await prepare(open, version, 'prepared');
    const root = createIsolatedV10AccountComposition(open), adapter = createIntegratedAccountScreenAdapter(root), h = overviewHarness(adapter);
    const idle = h.render(); assert.equal(idle.addDisabled, true); assert.equal(idle.overview, null);
    assert.ok(idle.onRefresh); assert.equal(await idle.onRefresh(), true);
    try {
      const pending = h.render(); assert.ok(pending.recovery); assert.equal(pending.recovery.status, 'prepared');
      assert.equal(pending.overview, null); assert.equal(pending.addDisabled, true);
      assert.equal(pending.onPullRefresh, undefined); assert.equal(pending.onRefresh, undefined);
      pending.onAdd(); pending.onOpenAccount('preserved'); assert.equal(h.entries.length, 0);
      assert.equal(pending.recovery.onAcknowledge, undefined);
      assert.ok(pending.recovery.onResume); assert.ok(pending.recovery.onCancel);
      h.focus(false); assert.equal(pending.recovery.onResume(), null); h.focus(true);
      assert.equal(await pending.recovery.onResume(), true);
      assert.equal(pending.recovery.onCancel(), null);
      const committed = h.render(); assert.ok(committed.recovery);
      assert.equal(committed.recovery.status, 'committed');
      assert.equal(committed.recovery.onResume, undefined); assert.equal(committed.recovery.onCancel, undefined);
      assert.ok(committed.recovery.onAcknowledge);
      assert.equal(await committed.recovery.onAcknowledge(), true);
      if (version === 3) {
        const continuation = h.render(); assert.equal(continuation.addDisabled, true); assert.equal(continuation.overview, null);
        assert.equal(physical(path).version, 3); assert.ok(continuation.onRefresh);
        assert.equal(await continuation.onRefresh(), true);
      }
      assert.ok(h.render().overview); assert.equal(h.render().addDisabled, false);
      assert.equal(h.feedback(), version === 3 ? 4 : 3);
    } finally { assert.equal(await root.close(), true); }
  }));
}

test('C8c3b pull refresh claims the current owner once and rejects stale entry during the read', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open);
  const adapter = createIntegratedAccountScreenAdapter(root), h = overviewHarness(adapter);
  assert.equal(await root.initialize(), true);
  try {
    const shown = integrated(root), view = h.render(shown), opens = stats.opens;
    let release = () => {}, notify = () => {};
    const wait = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { notify = resolve; });
    let first = true;
    faults.awaitAll = async () => { if (first) { first = false; notify(); await wait; } };
    h.focus(false);
    assert.equal(requestIntegratedOverviewRefresh(adapter, shown, h.isFocused, h.tap), null);
    h.focus(true);
    const pull = requestIntegratedOverviewRefresh(adapter, shown, h.isFocused, h.tap);
    assert.ok(pull);
    try {
      await entered;
      assert.equal(h.feedback(), 1);
      assert.equal(requestIntegratedOverviewRefresh(adapter, shown, h.isFocused, h.tap), null);
      assert.equal(requestIntegratedOverviewRefresh(adapter, adapter.getSnapshot(), h.isFocused, h.tap), null);
      const during = h.render(adapter.getSnapshot(), true);
      assert.equal(during.refreshing, true); assert.ok(during.onPullRefresh);
      assert.equal(during.overview, null); assert.equal(during.addDisabled, true);
      view.onAdd(); view.onOpenAccount('investment'); assert.equal(h.entries.length, 0);
    } finally { release(); }
    assert.equal(await pull, true); assert.equal(h.feedback(), 1);
    assert.ok(h.render().overview); assert.equal(h.render().refreshing, false);
    assert.equal(requestIntegratedOverviewRefresh(adapter, shown, h.isFocused, h.tap), null);
    assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  assert.deepEqual(physical(path), before);
}));

const alwaysFocused = () => true;
function detailBinding(root: Composition, accountId: string) {
  const adapter = createIntegratedAccountScreenAdapter(root);
  const entry = adapter.captureEntry(adapter.getSnapshot(), { kind: 'detail', source: 'saved', accountId }, alwaysFocused);
  assert.ok(entry);
  const binding = bindIntegratedAccountDetail(adapter, entry); assert.ok(binding);
  return { adapter, entry, binding };
}
async function detailRead(binding: IntegratedDetailBinding, root: Composition) {
  const ticket = binding.capture(root.getSnapshot(), alwaysFocused); assert.ok(ticket);
  const verified = await binding.read(ticket, alwaysFocused, alwaysFocused); assert.ok(verified);
  return verified;
}

test('C8c3d integrated Detail reads six groups and original terms from the same verified runtime', async () => fixture(async (path, open, stats) => {
  await prepare(open, 10, 'acknowledged');
  const journal = createIsolatedSharedV10AccountOwner(open);
  try {
    await journal.initialize();
    for (const command of [card(), wallet(), loan(), investment('usd', 'USD')]) await seed(journal, command, 'acknowledged');
  } finally { await journal.close(); }
  const before = physical(path), root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  const preferences = defaultCurrencyPreferences();
  try {
    const shown = integrated(root), opens = stats.opens;
    for (const [id, type] of [['preserved', 'cash'], ['bank', 'bank'], ['card', 'credit-card'], ['wallet', 'wallet'],
      ['loan', 'loan'], ['investment', 'investment'], ['usd', 'investment']] as const) {
      const { binding, entry } = detailBinding(root, id);
      assert.equal(entry.snapshot, shown);
      const verified = await detailRead(binding, root);
      assert.equal(verified.entry.snapshot.runtime, shown.runtime);
      assert.equal(verified.history.account.type, type);
      assert.equal(verified.history.account.id, id);
      const projected = binding.project(verified, preferences); assert.ok(projected);
      assert.deepEqual(projected.model, buildAccountDetail(id, verified.history, money => formatAccountAmount(money, preferences)));
      const zero = formatAccountAmount({ currency: verified.history.account.currency, minorUnits: 0 }, preferences);
      assert.equal(projected.model.monthly.deposit, zero);
      assert.equal(projected.model.monthly.withdraw, zero);
      assert.equal(projected.model.monthly.total, zero);
      assert.equal(!!projected.model.creditCard, type === 'credit-card');
      assert.equal(!!projected.model.loan, type === 'loan');
      assert.equal(!!projected.model.investment, type === 'investment');
      if (type === 'loan') assert.equal(projected.model.loan?.confirmedAsOf, date);
      if (type === 'investment') {
        assert.equal(projected.model.investment?.confirmedAsOf, date);
        assert.equal(projected.model.investment?.tenure, '36 months');
      }
      if (id === 'usd') assert.equal(projected.model.currency, 'USD');
      assert.equal(projected.paymentModes !== null, type === 'bank');
      assert.equal(binding.modeTarget(verified) !== null, type === 'bank');
      assert.equal(binding.project({ ...verified }, preferences), null);
      if (type !== 'bank') assert.equal(binding.dispatchMode(verified, { kind: 'add', name: 'No', modeKind: 'upi' }, alwaysFocused, () => assert.fail('no feedback')), null);
    }
    assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  assert.deepEqual(physical(path), before);
}));

test('C8c3d Bank mode changes admit exact verified revisions once and preserve the posted history', async () => fixture(async (path, open, stats) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open, () => new Date(2026, 11, 10, 12));
  assert.equal(await root.initialize(), true);
  try {
    const { adapter, binding, entry } = detailBinding(root, 'bank');
    const first = await detailRead(binding, root), opens = stats.opens;
    let taps = 0;
    const tap = () => { assert.notEqual(adapter.getSnapshot(), first.entry.snapshot); taps++; };
    const add = { kind: 'add', name: 'Synthetic Cheque', modeKind: 'cheque' } as const;
    assert.equal(binding.dispatchMode(first, add, () => false, tap), null);
    assert.equal(binding.dispatchMode({ ...first }, add, alwaysFocused, tap), null);
    assert.equal(binding.dispatchMode(first, { kind: 'delete', modeId: 'missing' }, alwaysFocused, tap), null);
    assert.equal(taps, 0);
    const added = binding.dispatchMode(first, add, alwaysFocused, tap); assert.ok(added);
    assert.equal(taps, 1); assert.equal(binding.dispatchMode(first, add, alwaysFocused, tap), null);
    assert.equal(await added, true);
    assert.equal(binding.currentRead(first), false);
    assert.equal(binding.project(first, defaultCurrencyPreferences()), null);
    assert.equal(bindIntegratedAccountDetail(adapter, entry), null);
    const second = await detailRead(binding, root);
    assert.equal(second.entry.snapshot.runtime, entry.snapshot.runtime);
    assert.ok(second.entry.snapshot.value.revision > first.entry.snapshot.value.revision);
    assert.equal(second.history.bankRevision, (first.history.bankRevision ?? -1) + 1);
    const mode = second.history.paymentModes.find(item => item.name === add.name); assert.ok(mode);
    assert.equal(binding.modeIntent(second, add), null); // Cheque capacity is one.
    const edit = { kind: 'edit', modeId: mode.id, name: 'Synthetic Internet', modeKind: 'internetBanking' } as const;
    const edited = binding.dispatchMode(second, edit, alwaysFocused, () => { assert.notEqual(adapter.getSnapshot(), second.entry.snapshot); taps++; });
    assert.ok(edited); assert.equal(await edited, true);
    const third = await detailRead(binding, root);
    assert.equal(third.history.paymentModes.find(item => item.id === mode.id)?.name, edit.name);
    assert.equal(third.history.paymentModes.find(item => item.id === mode.id)?.kind, edit.modeKind);
    assert.equal(binding.dispatchMode(second, edit, alwaysFocused, tap), null);
    const removed = binding.dispatchMode(third, { kind: 'delete', modeId: mode.id }, alwaysFocused, () => { assert.notEqual(adapter.getSnapshot(), third.entry.snapshot); taps++; });
    assert.ok(removed); assert.equal(await removed, true);
    const last = await detailRead(binding, root);
    assert.equal(taps, 3);
    assert.deepEqual(last.history.paymentModes, first.history.paymentModes);
    assert.deepEqual(last.history.account, first.history.account);
    assert.deepEqual(last.history.balance, first.history.balance);
    assert.deepEqual(last.history.movements, first.history.movements);
    assert.equal(last.history.bankRevision, (first.history.bankRevision ?? -1) + 3);
    assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  const after = physical(path);
  for (const table of ['ledger_events', 'ledger_entries', 'account_create_operations']) assert.deepEqual(after.records[table], before.records[table]);
  assert.equal(after.records.bank_lifecycle_operations.length, 3);
  assert.deepEqual(after.records.pending_bank_lifecycle, []);
  assert.deepEqual(after.records.pending_account_create, []);
}));

test('C8c3d stale mount, read focus and same-account selection cannot publish or mutate old history', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  try {
    const { adapter, binding, entry } = detailBinding(root, 'bank');
    const wrong = adapter.captureEntry(adapter.getSnapshot(), { kind: 'manage' }, alwaysFocused); assert.ok(wrong);
    assert.equal(bindIntegratedAccountDetail(adapter, wrong), null);
    assert.equal(await binding.read(entry, alwaysFocused, alwaysFocused), null); // Not issued by this binding.
    let selected = binding.capture(root.getSnapshot(), alwaysFocused); assert.ok(selected);
    const stale = selected;
    let focused = true, release = () => {}, notify = () => {};
    const wait = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { notify = resolve; });
    let first = true;
    faults.awaitAll = async () => { if (first) { first = false; notify(); await wait; } };
    const oldRead = binding.read(stale, () => selected === stale, () => focused);
    try {
      await entered;
      focused = false;
      selected = binding.capture(root.getSnapshot(), alwaysFocused);
      assert.ok(selected); assert.notEqual(selected, stale);
    } finally { release(); }
    assert.equal(await oldRead, null);
    focused = true;
    const live = selected; assert.ok(live);
    const verified = await binding.read(live, () => selected === live, () => focused); assert.ok(verified);
    const other = detailBinding(root, 'bank').binding;
    assert.equal(other.project(verified, defaultCurrencyPreferences()), null);
    assert.equal(other.dispatchMode(verified, { kind: 'delete', modeId: 'bank:upi' }, alwaysFocused, () => assert.fail()), null);
    const replacement = binding.capture(root.getSnapshot(), alwaysFocused); assert.ok(replacement);
    assert.equal(binding.currentRead(verified), false);
    assert.equal(binding.dispatchMode(verified, { kind: 'delete', modeId: 'bank:upi' }, alwaysFocused, () => assert.fail()), null);
    const freshRead = await binding.read(replacement, alwaysFocused, alwaysFocused); assert.ok(freshRead);
    assert.equal(await entry.snapshot.runtime.refresh(), true);
    assert.equal(bindIntegratedAccountDetail(adapter, entry), null);
    assert.equal(binding.currentRead(freshRead), false);
    assert.equal(binding.currentRead(verified), false);
    assert.equal(binding.dispatchMode(verified, { kind: 'delete', modeId: 'bank:upi' }, alwaysFocused, () => assert.fail()), null);
    assert.ok(await detailRead(binding, root));
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  assert.equal(createIntegratedAccountScreenAdapter(root).getStatus(root.getSnapshot()).entryAllowed, false);
  assert.deepEqual(physical(path), before);
}));

test('C8c3d uncertain Bank acknowledgement hides Detail and requires explicit recovery without a repeated write', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open, () => new Date(2026, 11, 10, 12));
  assert.equal(await root.initialize(), true);
  try {
    const { adapter, binding } = detailBinding(root, 'bank');
    const verified = await detailRead(binding, root);
    let faulted = false, taps = 0;
    const tap = () => { taps++; };
    const action = { kind: 'add', name: 'Synthetic Cheque', modeKind: 'cheque' } as const;
    faults.afterRun = sql => {
      if (sql.startsWith('DELETE FROM pending_bank_lifecycle')) {
        faulted = true;
        throw new Error('Synthetic acknowledgement rollback');
      }
    };
    const op = binding.dispatchMode(verified, action, alwaysFocused, tap); assert.ok(op);
    assert.equal(await op, true);
    assert.equal(faulted, true); assert.equal(taps, 1);
    faults.afterRun = undefined;
    const uncertain = integrated(root);
    assert.equal(uncertain.value.status, 'recovering');
    assert.equal(uncertain.value.bankRecovery?.status, 'unknown');
    assert.equal(binding.capture(uncertain, alwaysFocused), null);
    assert.equal(binding.project(verified, defaultCurrencyPreferences()), null);
    assert.equal(binding.dispatchMode(verified, action, alwaysFocused, tap), null);
    assert.equal(adapter.dispatchRecovery(uncertain, 'acknowledge', alwaysFocused, tap), null);
    const inspect = adapter.dispatchRecovery(uncertain, 'inspect', alwaysFocused, tap); assert.ok(inspect);
    assert.equal(await inspect, true);
    const committed = integrated(root); assert.equal(committed.value.bankRecovery?.status, 'committed');
    assert.equal(binding.capture(committed, alwaysFocused), null);
    const ack = adapter.dispatchRecovery(committed, 'acknowledge', alwaysFocused, tap); assert.ok(ack);
    assert.equal(await ack, true);
    const fresh = await detailRead(binding, root);
    assert.equal(fresh.history.paymentModes.filter(mode => mode.name === action.name).length, 1);
    assert.deepEqual(fresh.history.movements, verified.history.movements);
    assert.deepEqual(fresh.history.balance, verified.history.balance);
    assert.equal(taps, 3); assert.equal(stats.peak, 1);
  } finally { faults.afterRun = undefined; assert.equal(await root.close(), true); }
  const after = physical(path);
  assert.equal(after.records.bank_lifecycle_operations.length, 1);
  assert.deepEqual(after.records.pending_bank_lifecycle, []);
  assert.deepEqual(after.records.ledger_events, before.records.ledger_events);
  assert.deepEqual(after.records.ledger_entries, before.records.ledger_entries);
}));

function managementBinding(root: Composition) {
  const adapter = createIntegratedAccountScreenAdapter(root);
  const entry = adapter.captureEntry(adapter.getSnapshot(), { kind: 'manage' }, alwaysFocused); assert.ok(entry);
  const binding = bindIntegratedManageAccounts(adapter, entry); assert.ok(binding);
  return { adapter, entry, binding };
}
function managementList(binding: IntegratedManagementBinding, root: Composition) {
  const list = binding.list(root.getSnapshot()); assert.ok(list);
  return list;
}

test('C8c3e Cash and Bank rename and exact-zero archive use one verified V10 owner without posting movements', async () => fixture(async (path, open, stats) => {
  await prepare(open, 10, 'acknowledged');
  const journal = createIsolatedSharedV10AccountOwner(open);
  try {
    await journal.initialize();
    const zeroCash: CashCreateCommand = { ...common('cash-zero', '0'), kind: 'cash', openingAmount: '0' };
    const zeroBank: BankCreateCommand = { ...common('bank-zero', '0'), kind: 'bank', openingAmount: '0', paymentModes: [] };
    for (const command of [zeroCash, zeroBank, card(), wallet(), loan()]) await seed(journal, command, 'acknowledged');
  } finally { await journal.close(); }
  const before = physical(path), root = createIsolatedV10AccountComposition(open, () => new Date(2026, 11, 10, 12));
  assert.equal(await root.initialize(), true);
  try {
    const { adapter, entry, binding } = managementBinding(root), opens = stats.opens;
    let list = managementList(binding, root), taps = 0;
    assert.equal(binding.list(root.getSnapshot()), list);
    assert.deepEqual(list.model.active.map(row => row.account.id).sort(), ['cash-zero', 'preserved']);
    assert.deepEqual(list.bankActive.map(row => row.account.id).sort(), ['bank', 'bank-zero']);
    assert.equal(list.model.archived.length, 0); assert.equal(list.bankArchived.length, 0);
    const add = binding.captureAdd(list, alwaysFocused); assert.ok(add); assert.equal(add.snapshot.runtime, entry.snapshot.runtime);
    assert.equal(binding.captureAdd(list, () => false), null);
    assert.equal(bindIntegratedManageAccounts(adapter, add), null);
    const cash = binding.capture(list, 'cash', 'preserved', alwaysFocused), bank = binding.capture(list, 'bank', 'bank', alwaysFocused);
    assert.ok(cash); assert.ok(bank);
    assert.equal(binding.intent(cash, 'archive', ''), null);
    assert.equal(binding.intent(bank, 'archive', ''), null);
    assert.equal(binding.intent(cash, 'rename', ' '), null);
    assert.equal(binding.capture(list, 'cash', 'wallet', alwaysFocused), null);
    assert.equal(binding.capture(list, 'bank', 'card', alwaysFocused), null);
    assert.equal(binding.capture(list, 'cash', 'bank-zero', alwaysFocused), null);
    assert.equal(binding.capture(list, 'bank', 'bank-zero', () => false), null);
    for (const [lane, id, name] of [['cash', 'cash-zero', 'Renamed Cash'], ['bank', 'bank-zero', 'Renamed Bank']] as const) {
      for (const kind of ['rename', 'archive'] as const) {
        const displayed = list, target = binding.capture(displayed, lane, id, alwaysFocused); assert.ok(target);
        assert.equal(binding.dispatch({ ...target }, kind, name, alwaysFocused, () => assert.fail()), null);
        assert.equal(binding.dispatch(target, kind, name, () => false, () => assert.fail()), null);
        const tap = () => { assert.notEqual(root.getSnapshot(), displayed.snapshot); taps++; };
        const operation = binding.dispatch(target, kind, name, alwaysFocused, tap); assert.ok(operation);
        assert.equal(binding.list(root.getSnapshot()), null);
        assert.equal(binding.dispatch(target, kind, name, alwaysFocused, tap), null);
        assert.equal(await operation, true);
        assert.match(binding.outcome(lane, kind), kind === 'rename' ? /renamed/ : /archived/);
        assert.equal(binding.currentTarget(target), false);
        assert.equal(binding.captureAdd(displayed, alwaysFocused), null);
        assert.equal(binding.list(displayed.snapshot), null);
        list = managementList(binding, root);
        assert.equal(list.snapshot.runtime, entry.snapshot.runtime);
        assert.ok(list.snapshot.value.revision > displayed.snapshot.value.revision);
        const rows = lane === 'cash' ? (kind === 'archive' ? list.model.archived : list.model.active)
          : kind === 'archive' ? list.bankArchived : list.bankActive;
        assert.equal(rows.find(row => row.account.id === id)?.account.name, name);
        if (kind === 'archive') {
          assert.equal(binding.capture(list, lane, id, alwaysFocused), null);
          assert.equal(adapter.captureEntry(root.getSnapshot(), { kind: 'detail', source: 'saved', accountId: id }, alwaysFocused), null);
        }
      }
    }
    assert.equal(taps, 4);
    assert.equal(bindIntegratedManageAccounts(adapter, entry), null);
    assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  const after = physical(path);
  for (const table of ['ledger_events', 'ledger_entries', 'account_create_operations']) assert.deepEqual(after.records[table], before.records[table]);
  assert.equal(after.records.bank_lifecycle_operations.length, 2);
  assert.deepEqual(after.records.pending_bank_lifecycle, []);
  assert.deepEqual(after.records.pending_account_create, []);
}));

test('C8c3e management lists and actions fail closed during active editor and delayed refresh', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createIsolatedV10AccountComposition(open);
  assert.equal(await root.initialize(), true);
  const { binding, entry } = managementBinding(root);
  try {
    const initial = managementList(binding, root), target = binding.capture(initial, 'cash', 'preserved', alwaysFocused); assert.ok(target);
    const lease = initial.snapshot.runtime.attachEditor(() => { throw Error('Unused draft'); }); assert.ok(lease);
    assert.equal(binding.list(root.getSnapshot()), null); assert.equal(binding.currentTarget(target), false);
    assert.equal(binding.dispatch(target, 'rename', 'Wrong', alwaysFocused, () => assert.fail()), null);
    assert.equal(binding.captureAdd(initial, alwaysFocused), null);
    assert.equal(lease.release(), true);
    const current = managementList(binding, root);
    assert.equal(binding.currentTarget(target), false);
    let release = () => {}, notify = () => {};
    const wait = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { notify = resolve; });
    let first = true, taps = 0;
    faults.awaitAll = async () => { if (first) { first = false; notify(); await wait; } };
    const tap = () => { taps++; };
    const bank = binding.capture(current, 'bank', 'bank', alwaysFocused); assert.ok(bank);
    assert.equal(binding.refresh(current.snapshot, () => false, tap), null);
    const refresh = binding.refresh(current.snapshot, alwaysFocused, tap); assert.ok(refresh);
    try {
      await entered;
      assert.equal(binding.list(root.getSnapshot()), null);
      assert.equal(binding.refresh(root.getSnapshot(), alwaysFocused, tap), null);
      assert.equal(binding.dispatch(bank, 'rename', 'Wrong', alwaysFocused, tap), null);
      assert.equal(binding.captureAdd(current, alwaysFocused), null);
      assert.equal(taps, 1);
    } finally { release(); }
    assert.equal(await refresh, true);
    assert.equal(binding.currentTarget(bank), false);
    const fresh = managementList(binding, root);
    assert.equal(fresh.snapshot.runtime, entry.snapshot.runtime);
    assert.ok(fresh.snapshot.value.revision > current.snapshot.value.revision);
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await root.close(), true); }
  assert.equal(binding.ownerCurrent(), false);
  assert.equal(binding.list(root.getSnapshot()), null);
  assert.deepEqual(physical(path), before);
}));

test('C8c3e uncertain Bank archive requires explicit recovery and never repeats the lifecycle write', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const journal = createIsolatedSharedV10AccountOwner(open);
  try {
    await journal.initialize();
    await seed(journal, { ...common('bank-zero', '0'), kind: 'bank', openingAmount: '0', paymentModes: [] }, 'acknowledged');
  } finally { await journal.close(); }
  const before = physical(path), root = createIsolatedV10AccountComposition(open, () => new Date(2026, 11, 10, 12));
  assert.equal(await root.initialize(), true);
  try {
    const { adapter, binding } = managementBinding(root), list = managementList(binding, root);
    const target = binding.capture(list, 'bank', 'bank-zero', alwaysFocused); assert.ok(target);
    let faulted = false, taps = 0;
    const tap = () => { taps++; };
    faults.afterRun = sql => {
      if (sql.startsWith('DELETE FROM pending_bank_lifecycle')) {
        faulted = true; throw new Error('Synthetic acknowledgement rollback');
      }
    };
    const operation = binding.dispatch(target, 'archive', '', alwaysFocused, tap); assert.ok(operation);
    assert.equal(await operation, true); assert.equal(faulted, true); assert.equal(taps, 1);
    faults.afterRun = undefined;
    const uncertain = integrated(root);
    assert.equal(uncertain.value.bankRecovery?.status, 'unknown');
    assert.equal(binding.list(uncertain), null);
    assert.match(binding.outcome('bank', 'archive'), /could not be verified/);
    assert.equal(binding.captureAdd(list, alwaysFocused), null);
    assert.equal(binding.dispatch(target, 'archive', '', alwaysFocused, tap), null);
    assert.equal(binding.refresh(uncertain, alwaysFocused, tap), null);
    assert.equal(adapter.dispatchRecovery(uncertain, 'acknowledge', alwaysFocused, tap), null);
    const inspect = adapter.dispatchRecovery(uncertain, 'inspect', alwaysFocused, tap); assert.ok(inspect);
    assert.equal(await inspect, true);
    const committed = integrated(root); assert.equal(committed.value.bankRecovery?.status, 'committed');
    assert.equal(binding.list(committed), null);
    const ack = adapter.dispatchRecovery(committed, 'acknowledge', alwaysFocused, tap); assert.ok(ack);
    assert.equal(await ack, true);
    const fresh = managementList(binding, root);
    assert.equal(fresh.bankArchived.filter(row => row.account.id === 'bank-zero').length, 1);
    assert.equal(binding.capture(fresh, 'bank', 'bank-zero', alwaysFocused), null);
    assert.equal(taps, 3); assert.equal(stats.peak, 1);
  } finally { faults.afterRun = undefined; assert.equal(await root.close(), true); }
  const after = physical(path);
  assert.equal(after.records.bank_lifecycle_operations.length, 1);
  assert.deepEqual(after.records.pending_bank_lifecycle, []);
  assert.deepEqual(after.records.ledger_events, before.records.ledger_events);
  assert.deepEqual(after.records.ledger_entries, before.records.ledger_entries);
}));

for (const version of [3, 10] as const) {
  test('C8c4 U02 V' + version + ' recovery and delayed Detail reads retain one owner across host remount and scene exit', async () => fixture(async (path, open, stats, faults) => {
    await prepare(open, version, 'prepared');
    const root = createIsolatedV10AccountComposition(open), adapter = createIntegratedAccountScreenAdapter(root);
    const coordinator = createIntegratedAccountCompositionNavigation(adapter);
    const initialHost = coordinator.attach(); assert.ok(initialHost);
    let host = initialHost, focused = true, taps = 0;
    const tap = () => { taps++; };
    function overview() {
      const scene = coordinator.getSnapshot(), shown = adapter.getSnapshot(), lease = host;
      assert.equal(scene.kind, 'overview');
      const scope = () => focused && lease.isCurrent(scene);
      return { scene, shown, scope, view: buildIntegratedAccountOverviewPresentation(adapter, shown, {
        preferences: defaultCurrencyPreferences(), gate: createSettingsNavigationGate(), tap, isFocused: scope,
        isCurrencyCurrent: () => true, refreshing: false, onPullRefresh: () => {},
        onEntry: entry => { assert.equal(lease.enter(scene, entry, scope), true); },
      }) };
    }
    try {
      const idle = overview();
      assert.equal(idle.view.addDisabled, true);
      assert.equal(coordinator.openManage(idle.scene, idle.shown, idle.scope), false);
      assert.ok(idle.view.onRefresh); assert.equal(await idle.view.onRefresh(), true);
      const prior = overview(); assert.ok(prior.view.recovery);
      assert.equal(prior.view.recovery.status, 'prepared');
      assert.equal(prior.view.overview, null); assert.equal(prior.view.addDisabled, true);
      prior.view.onAdd(); prior.view.onOpenAccount('preserved');
      assert.equal(coordinator.openManage(prior.scene, prior.shown, prior.scope), false);
      assert.ok(prior.view.recovery.onResume);
      assert.equal(host.release(), true);
      const next = coordinator.attach(); assert.ok(next); host = next;
      assert.equal(prior.scope(), false);
      assert.equal(prior.view.recovery.onResume(), null);
      assert.equal(host.isCurrent(prior.scene), false);
      const pending = overview(); assert.ok(pending.view.recovery);
      assert.ok(pending.view.recovery.onResume);
      focused = false; assert.equal(pending.view.recovery.onResume(), null); focused = true;
      assert.equal(await pending.view.recovery.onResume(), true);
      assert.equal(pending.view.recovery.onResume(), null);
      const committed = overview(); assert.ok(committed.view.recovery);
      assert.equal(committed.view.recovery.status, 'committed');
      assert.ok(committed.view.recovery.onAcknowledge);
      assert.equal(await committed.view.recovery.onAcknowledge(), true);
      if (version === 3) {
        const continuation = overview(); assert.equal(continuation.view.overview, null);
        assert.equal(physical(path).version, 3);
        assert.ok(continuation.view.onRefresh);
        assert.equal(await continuation.view.onRefresh(), true);
      }
      const home = overview(); assert.ok(home.view.overview);
      const runtime = integrated(root).runtime, opens = stats.opens;
      home.view.onOpenAccount('preserved');
      const detail = coordinator.getSnapshot(); if (detail.kind !== 'detail') assert.fail('Detail not admitted');
      const detailHost = host, detailScope = () => focused && detailHost.isCurrent(detail);
      const binding = bindIntegratedAccountDetail(adapter, detail.entry, detailScope); assert.ok(binding);
      const ticket = binding.capture(root.getSnapshot(), detailScope); assert.ok(ticket);
      let release = () => {}, notify = () => {};
      const wait = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { notify = resolve; });
      let first = true;
      faults.awaitAll = async () => { if (first) { first = false; notify(); await wait; } };
      const read = binding.read(ticket, detailScope, detailScope);
      try {
        await entered;
        assert.equal(host.exit(detail, detail.entry, detailScope), true);
        assert.equal(detailScope(), false);
        assert.equal(host.exit(detail, detail.entry, () => true), false);
      } finally { release(); }
      assert.equal(await read, null);
      assert.equal(binding.capture(root.getSnapshot(), () => true), null);
      const addHome = overview(); addHome.view.onAdd();
      const add = coordinator.getSnapshot(); if (add.kind !== 'add') assert.fail('Add not admitted');
      const addHost = host, addScope = () => focused && addHost.isCurrent(add);
      const editor = bindIntegratedAddAccount(adapter, add.entry, addScope); assert.ok(editor);
      const lease = editor.attachEditor(() => { throw Error('Unused synthetic form'); }); assert.ok(lease);
      assert.equal(host.release(), true);
      const remount = coordinator.attach(); assert.ok(remount); host = remount;
      assert.equal(editor.isCurrent(), false); assert.equal(await lease.retryRefresh(), false);
      assert.equal(editor.attachEditor(() => { throw Error('Stale form'); }), null);
      const blocked = overview(); assert.equal(blocked.view.overview, null); assert.equal(blocked.view.addDisabled, true);
      assert.equal(coordinator.openManage(blocked.scene, blocked.shown, blocked.scope), false);
      assert.equal(lease.release(), true); // Unmount cleanup can release its own retired lease.
      const restored = overview(); assert.ok(restored.view.overview);
      assert.equal(adapter.getRuntime(root.getSnapshot()), runtime);
      assert.equal(stats.opens, opens); assert.equal(stats.peak, 1);
      assert.equal(taps, version === 3 ? 5 : 4); // initialize, resume, acknowledge, optional Continue, Detail tap
    } finally { host.release(); assert.equal(await root.close(), true); }
    assert.equal(physical(path).version, 10);
    assert.deepEqual(physical(path).records.pending_account_create, []);
    assert.deepEqual(physical(path).records.pending_bank_lifecycle, []);
  }));
}


// D04.5b: the selected automatic owner cannot inherit retained migration authority.
test('D04.5b fresh bootstrap is inert, exclusive and reopens saved V10 rows on cold start', async () => fixture(async (path, open, stats) => {
  const root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(stats.opens, 0);
  const initial = root.initialize();
  assert.equal(await root.initialize(), false);
  assert.equal(await initial, true);
  const ready = integrated(root);
  assert.deepEqual(ready.value.rows, defaultCashRows);
  assert.equal(ready.value.status, 'ready');
  assert.equal(await root.close(), true);
  const journal = createIsolatedSharedV10AccountOwner(open);
  try { await journal.initialize(); await seed(journal, cash(), 'acknowledged'); }
  finally { await journal.close(); }
  const before = physical(path), cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(await cold.initialize(), true);
  assert.equal(integrated(cold).value.rows?.filter(row => row.account.name === 'cash').length, 1);
  assert.equal(await cold.initialize(), false);
  assert.equal(await cold.close(), true);
  assert.deepEqual(physical(path), before);
  assert.equal(stats.peak, 1);
}));
for (const version of [2, 3, 4, 5, 6, 7, 8, 9] as const) {
  test('D04.5b refuses retained V' + version + ' without migration or recovery writes', async () => fixture(async (path, open, stats) => {
    await prepare(open, version, 'prepared');
    const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency), opens = stats.opens;
    assert.equal(await root.initialize(), false);
    assert.equal(root.getSnapshot().status, 'blocked');
    assert.equal(stats.opens, opens + 1);
    assert.equal(await root.continueUpgrade(root.getSnapshot()), false);
    assert.equal(await root.recover('resume', root.getSnapshot()), false);
    assert.equal(await root.initialize(), false);
    assert.deepEqual(physical(path), before);
    assert.equal(await root.close(), true);
    assert.equal(stats.peak, 1);
  }));
}
for (const phase of ['prepared', 'committed'] as const) {
  for (const lane of ['create', 'bank-lifecycle'] as const) {
    test('D04.5b pending V10 ' + lane + ' ' + phase + ' requires explicit recovery without replay', async () => fixture(async (path, open) => {
      await prepare(open, 10, phase, lane);
      const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
      assert.equal(await root.initialize(), true);
      const view = integrated(root), adapter = createIntegratedAccountScreenAdapter(root, { automaticStartup: true });
      assert.equal(view.value.status, 'recovering');
      assert.equal(adapter.getStatus(view).entryAllowed, false);
      assert.ok(adapter.getStatus(view).recovery);
      assert.equal(adapter.captureEntry(view, { kind: 'add' }, alwaysFocused), null);
      assert.deepEqual(physical(path), before);
      const inspect = adapter.dispatchRecovery(view, 'inspect', alwaysFocused, () => {});
      assert.ok(inspect); assert.equal(await inspect, true);
      assert.deepEqual(physical(path), before);
      assert.equal(await root.close(), true);
    }));
  }
}
test('D04.5b unknown schema and occupied version zero fail closed without writes', async () => {
  for (const version of [0, 1, 11]) await fixture(async (path, open) => {
    raw(path, db => { db.exec("CREATE TABLE unexpected(value TEXT); INSERT INTO unexpected VALUES ('synthetic'); PRAGMA user_version=" + version); });
    const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await root.initialize(), false);
    assert.equal(root.getSnapshot().status, 'blocked');
    assert.deepEqual(physical(path), before);
    assert.equal(await root.close(), true);
  });
});

test('D04.5b timeout does not close SQLite, authorize duplicate startup or enable unverified entry', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  const adapter = createIntegratedAccountScreenAdapter(root, { automaticStartup: true });
  assert.equal(adapter.getStatus(root.getSnapshot()).rootAction, null);
  assert.equal(adapter.dispatchRecovery(root.getSnapshot(), 'initialize', alwaysFocused, () => assert.fail()), null);
  let release!: () => void, entered!: () => void, expire!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const active = new Promise<void>(resolve => { entered = resolve; });
  let first = true;
  faults.awaitAll = async () => { if (first) { first = false; entered(); await wait; } };
  const startup = createAccountStorageStartup(root, 8, callback => { expire = callback; return () => {}; });
  const task = startup.start();
  await active;
  const opens = stats.opens;
  expire(); await task;
  assert.equal(startup.getSnapshot(), 'timed-out');
  assert.equal(startup.start(), task);
  assert.equal(await root.initialize(), false);
  assert.equal(await root.close(), false);
  assert.equal(stats.opens, opens); assert.equal(stats.active, 1);
  assert.equal(adapter.getStatus(root.getSnapshot()).entryAllowed, false);
  assert.equal(adapter.captureEntry(root.getSnapshot(), { kind: 'add' }, alwaysFocused), null);
  release();
  // Observe completion without polling or issuing another owner operation.
  await new Promise<void>(resolve => {
    if (startup.getSnapshot() === 'settled') { resolve(); return; }
    const unsubscribe = startup.subscribe(() => { if (startup.getSnapshot() === 'settled') { unsubscribe(); resolve(); } });
  });
  assert.equal(adapter.getStatus(root.getSnapshot()).entryAllowed, true);
  assert.equal(integrated(root).value.rows?.length, 3);
  assert.equal(await root.close(), true);
  assert.equal(stats.peak, 1);
  assert.deepEqual(physical(path), before);
}));

test('D04.5b failed V10 verification preserves explicit inspection retry and rejects corrupt schema', async () => fixture(async (path, open, stats, faults) => {
  await prepare(open, 10, 'acknowledged');
  const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  let fail = true;
  faults.beforeAll = () => { if (fail) { fail = false; throw new SqliteFoundationError('statement'); } };
  assert.equal(await root.initialize(), false);
  assert.equal(root.getSnapshot().status, 'inspection-required');
  const adapter = createIntegratedAccountScreenAdapter(root, { automaticStartup: true });
  const shown = root.getSnapshot();
  assert.equal(adapter.getStatus(shown).entryAllowed, false);
  assert.equal(adapter.getStatus(shown).rootAction?.action, 'inspect-storage');
  assert.equal(await root.initialize(), false);
  const retry = adapter.dispatchRecovery(shown, 'inspect-storage', alwaysFocused, () => {});
  assert.ok(retry); assert.equal(await retry, true);
  assert.equal(adapter.getStatus(root.getSnapshot()).entryAllowed, true);
  assert.equal(await root.close(), true);
  assert.deepEqual(physical(path), before);
  raw(path, db => db.exec('CREATE TABLE unexpected(value TEXT)'));
  const corrupt = physical(path), cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(await cold.initialize(), false);
  assert.equal(cold.getSnapshot().status, 'blocked');
  assert.deepEqual(physical(path), corrupt);
  assert.equal(await cold.close(), true); assert.equal(stats.peak, 1);
}));

test('D04.5b explicit inspection can retry empty bootstrap but cannot migrate an interrupted checkpoint', async () => fixture(async (path, open, stats, faults) => {
  const root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  let first = true;
  faults.beforeExec = sql => { if (first && sql === 'COMMIT') { first = false; throw new SqliteFoundationError('statement'); } };
  assert.equal(await root.initialize(), false);
  assert.equal(root.getSnapshot().status, 'inspection-required');
  assert.equal(physical(path).version, 0);
  assert.equal(await root.inspect(root.getSnapshot()), true);
  assert.equal(integrated(root).value.status, 'ready');
  assert.equal(await root.close(), true);
  // A retained checkpoint, even if from an earlier interrupted fresh bootstrap,
  // has no migration authority on the next process startup.
  raw(path, db => db.exec('PRAGMA user_version=9'));
  const before = physical(path), cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(await cold.initialize(), false);
  assert.equal(cold.getSnapshot().status, 'blocked');
  assert.equal(await cold.continueUpgrade(cold.getSnapshot()), false);
  assert.deepEqual(physical(path), before);
  assert.equal(await cold.close(), true); assert.equal(stats.peak, 1);
}));

// D04.5b.1: a fresh development file has one durable bootstrap commit.
for (const boundary of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 'commit'] as const) {
  test('D04.5b.1 failure at ' + boundary + ' rolls back every fresh migration and permits cold retry', async () => fixture(async (path, open, stats, faults) => {
    raw(path, () => {});
    const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    let version = 0, injected = false;
    faults.afterExec = sql => {
      const match = /^PRAGMA user_version = (\d+)$/.exec(sql);
      if (!match) return;
      version = Number(match[1]);
      // Another connection must still see the original empty file at every boundary.
      assert.deepEqual(physical(path), before);
      if (boundary === version) { injected = true; throw new Error('Synthetic migration interruption'); }
    };
    faults.beforeExec = sql => {
      if (boundary === 'commit' && version === 10 && sql === 'COMMIT') {
        injected = true; assert.deepEqual(physical(path), before);
        throw new Error('Synthetic precommit interruption');
      }
    };
    assert.equal(await root.initialize(), false);
    assert.equal(injected, true);
    assert.equal(root.getSnapshot().status, 'inspection-required');
    assert.deepEqual(physical(path), before);
    assert.equal(stats.active, 0);
    assert.equal(await root.close(), true);
    faults.beforeExec = undefined; faults.afterExec = undefined;
    const cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await cold.initialize(), true);
    assert.deepEqual(integrated(cold).value.rows, defaultCashRows);
    assert.equal(await cold.close(), true);
    assert.equal(physical(path).version, 10); assert.equal(stats.peak, 1);
  }));
}

for (const boundary of ['6', 'account-insert', 'receipt-insert', 'commit', 'committed']) {
  test('D04.5b.1 process termination at ' + boundary + ' leaves SQLite recoverable as V0 or committed V10', async () => fixture(async (path, open) => {
    raw(path, () => {}); const before = physical(path);
    const moduleUrl = new URL('../../src/platform/accounts/isolated-account-upgrade-orchestrator.ts', import.meta.url).href;
    const script = `
      import { DatabaseSync } from 'node:sqlite';
      import { writeSync } from 'node:fs';
      import { createV10DevelopmentAccountComposition } from ${JSON.stringify(moduleUrl)};
      let version = 0;
      function terminate() {
        // A checkpoint and distinct natural-exit sentinel distinguish termination from child failure.
        writeSync(1, 'checkpoint:' + ${JSON.stringify(boundary)} + '\\n');
        process.kill(process.pid, 'SIGKILL');
        process.exit(75);
      }
      const owner = createV10DevelopmentAccountComposition(async () => {
        const db = new DatabaseSync(process.argv[1]);
        return {
          exec: async sql => {
            if (${JSON.stringify(boundary)} === 'commit' && version === 10 && sql === 'COMMIT') terminate();
            db.exec(sql);
            if (${JSON.stringify(boundary)} === 'committed' && version === 10 && sql === 'COMMIT') terminate();
            const match = /^PRAGMA user_version = (\\d+)$/.exec(sql);
            if (match) version = Number(match[1]);
            if (${JSON.stringify(boundary)} === '6' && version === 6) terminate();
          },
          first: async (sql, params) => db.prepare(sql).get(...params) ?? null,
          all: async (sql, params) => db.prepare(sql).all(...params),
          run: async (sql, params) => {
            const result = db.prepare(sql).run(...params);
            if ((${JSON.stringify(boundary)} === 'account-insert' && sql.startsWith('INSERT INTO accounts(')) ||
                (${JSON.stringify(boundary)} === 'receipt-insert' && sql.startsWith('INSERT INTO account_create_operations('))) {
              terminate();
            }
            return { changes: Number(result.changes) };
          },
          close: async () => db.close(),
        };
      }, async work => work('INR'));
      await owner.initialize(); process.exit(74);
    `;
    const child = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script, path], {
      encoding: 'utf8', timeout: 20000,
    });
    assert.ifError(child.error);
    assert.equal(child.stdout.trim(), 'checkpoint:' + boundary);
    assert.equal(child.stderr.replace(/^.*ExperimentalWarning.*(?:\r?\n|$)/gm, '').replace(/^.*Use .*trace-warnings.*(?:\r?\n|$)/gm, '').trim(), '');
    // Windows TerminateProcess reports exit code 1 for self-SIGKILL, not a POSIX signal.
    assert.deepEqual({status: child.status, signal: child.signal}, process.platform === 'win32' ?
      {status: 1, signal: null} : {status: null, signal: 'SIGKILL'});
    // Let SQLite itself recover its hot journal through an ordinary writable open.
    raw(path, db => { assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, boundary === 'committed' ? 10 : 0); });
    if (boundary !== 'committed') assert.deepEqual(physical(path), before);
    const cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await cold.initialize(), true);
    assert.deepEqual(integrated(cold).value.rows, defaultCashRows);
    assert.equal(await cold.close(), true); assert.equal(physical(path).version, 10);
  }));
}

for (const race of ['occupied-v0', 'retained-v9']) {
  test('D04.5b.1 bootstrap transaction rejects ' + race + ' appearing after discovery', async () => fixture(async (path, open, stats, faults) => {
    let injected = false;
    faults.open = (db, ordinal) => {
      if (ordinal !== 2) return;
      injected = true;
      db.exec(race === 'occupied-v0' ? 'CREATE TABLE unexpected(value TEXT)' : 'PRAGMA user_version=9');
    };
    const root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await root.initialize(), false); assert.equal(injected, true);
    assert.equal(root.getSnapshot().status, 'blocked');
    const actual = physical(path);
    assert.equal(actual.version, race === 'occupied-v0' ? 0 : 9);
    assert.deepEqual(actual.objects.map(row => row.name), race === 'occupied-v0' ? ['unexpected'] : []);
    assert.equal(await root.close(), true); assert.equal(stats.peak, 1);
  }));
}

test('D04.5b.1 fresh capability rejects every existing V2-V10 file without a permissive fixture', async () => {
  for (const version of [2, 3, 4, 5, 6, 7, 8, 9, 10] as const) await fixture(async (path, open) => {
    await prepare(open, version, 'prepared'); const before = physical(path);
    const bootstrap = createFreshV10DevelopmentDatabase(open, 'INR', date);
    await assert.rejects(bootstrap.initialize(), (error: unknown) => error instanceof SqliteFoundationError && error.code === 'unsupported-schema');
    await bootstrap.close(); assert.deepEqual(physical(path), before);
  });
});

for (const fault of ['integrity', 'foreign-keys', 'nonempty-foundation'] as const) {
  test('D04.5b.1 final ' + fault + ' verification fails before fresh commit', async () => fixture(async (path, open) => {
    raw(path, () => {}); const before = physical(path);
    let ordinal = 0, injected = false;
    const wrapped = async (): Promise<SqliteDriver> => {
      const driver = await open(), bootstrap = ++ordinal === 2;
      let foreignKeyReads = 0;
      return { ...driver,
        first: async <T>(sql: string, params: readonly SqliteValue[]) => {
          if (bootstrap && fault === 'foreign-keys' && sql === 'PRAGMA foreign_keys' && ++foreignKeyReads === 2) {
            injected = true; return { foreign_keys: 0 } as T;
          }
          if (bootstrap && fault === 'nonempty-foundation' && sql === 'SELECT 1 FROM accounts LIMIT 1') {
            injected = true; return { value: 1 } as T;
          }
          return driver.first<T>(sql, params);
        },
        all: async <T>(sql: string, params: readonly SqliteValue[]) => {
          if (bootstrap && fault === 'integrity' && sql === 'PRAGMA integrity_check') {
            injected = true; return [{ integrity_check: 'synthetic corruption' }] as T[];
          }
          return driver.all<T>(sql, params);
        },
      };
    };
    const root = createV10DevelopmentAccountComposition(wrapped, verifiedCurrency);
    assert.equal(await root.initialize(), false); assert.equal(injected, true);
    assert.equal(root.getSnapshot().status, fault === 'foreign-keys' ? 'inspection-required' : 'blocked');
    assert.deepEqual(physical(path), before); assert.equal(await root.close(), true);
  }));
}

test('D04.5b.1 fresh timeout retains one uncommitted bootstrap without retry or unverified writes', async () => fixture(async (path, open, stats, faults) => {
  raw(path, () => {}); const before = physical(path), root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  const adapter = createIntegratedAccountScreenAdapter(root, { automaticStartup: true });
  let release!: () => void, entered!: () => void, expire!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; }), active = new Promise<void>(resolve => { entered = resolve; });
  faults.awaitAll = async sql => { if (sql === 'PRAGMA integrity_check') { entered(); await wait; } };
  const startup = createAccountStorageStartup(root, 8, callback => { expire = callback; return () => {}; });
  const task = startup.start(); await active;
  try {
    const opens = stats.opens;
    expire(); await task;
    assert.equal(startup.getSnapshot(), 'timed-out'); assert.equal(startup.start(), task);
    assert.equal(await root.initialize(), false); assert.equal(await root.inspect(root.getSnapshot()), false);
    assert.equal(await root.close(), false); assert.equal(stats.opens, opens); assert.equal(stats.active, 1);
    assert.equal(adapter.captureEntry(root.getSnapshot(), { kind: 'add' }, alwaysFocused), null);
    assert.deepEqual(physical(path), before);
  } finally { release(); }
  await new Promise<void>(resolve => {
    if (startup.getSnapshot() === 'settled') { resolve(); return; }
    const unsubscribe = startup.subscribe(() => { if (startup.getSnapshot() === 'settled') { unsubscribe(); resolve(); } });
  });
  assert.equal(adapter.getStatus(root.getSnapshot()).entryAllowed, true);
  assert.deepEqual(integrated(root).value.rows, defaultCashRows);
  assert.equal(await root.close(), true); assert.equal(physical(path).version, 10); assert.equal(stats.peak, 1);
}));

test('D04.5b.1 fresh bootstrap executes the unchanged ordered V1-V10 bytes in one write transaction', async () => fixture(async (path, open, stats, faults) => {
  let bootstrap = false; const statements: string[] = [];
  faults.open = (_db, ordinal) => { bootstrap = ordinal === 2; };
  faults.afterExec = sql => { if (bootstrap) statements.push(sql); };
  const root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(await root.initialize(), true);
  assert.deepEqual(statements.filter(sql => INVESTMENT_MIGRATIONS.some(migration => migration.sql === sql)), INVESTMENT_MIGRATIONS.map(migration => migration.sql));
  assert.equal(statements.filter(sql => sql === 'BEGIN IMMEDIATE').length, 1);
  assert.equal(statements.filter(sql => sql === 'COMMIT').length, 1);
  assert.equal(statements.filter(sql => sql === 'ROLLBACK').length, 0);
  assert.deepEqual(statements.filter(sql => /^PRAGMA user_version = /.test(sql)), INVESTMENT_MIGRATIONS.map(migration => 'PRAGMA user_version = ' + migration.version));
  assert.equal(await root.close(), true); assert.equal(physical(path).version, 10); assert.equal(stats.peak, 1);
}));

for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
  test('D04.10a verified empty V0 provisions one zero Cash and canonical receipt in ' + currency, async () => fixture(async (path, open, stats) => {
    const root = createV10DevelopmentAccountComposition(open, async work => work(currency), () => new Date(at));
    assert.equal(await root.initialize(), true);
    const rows = integrated(root).value.rows;
    assert.equal(rows?.length, 1);
    assert.deepEqual(rows?.[0], { account: { id: 'account:default-cash:v1', name: 'Cash', type: 'cash', currency, status: 'active' },
      balance: { currency, minorUnits: 0 }, paymentModes: [] });
    const overview = integrated(root).runtime.getOverview({ ...defaultCurrencyPreferences(), mainCode: currency });
    assert.deepEqual(overview?.groups.map(group => group.id), ['cash']);
    assert.equal(overview?.groups[0].rows.length, 1);
    assert.equal(overview?.groups[0].totals[0].tone, 'zero');
    assert.equal(await root.close(), true);
    const state = physical(path);
    assert.equal(state.version, 10);
    assert.equal(state.records.accounts.length, 1);
    assert.equal(state.records.account_create_operations.length, 1);
    assert.equal(state.records.account_create_operations[0].result_account_id, 'account:default-cash:v1');
    assert.equal(state.records.account_create_operations[0].operation_key, 'create:default-cash:v1');
    for (const [table, records] of Object.entries(state.records)) {
      if (table !== 'accounts' && table !== 'account_create_operations') assert.equal(records.length, 0, table);
    }
    assert.equal(stats.peak, 1);
  }));
}

for (const scenario of [
  { label: 'positive offset crosses local midnight', zone: 'Pacific/Kiritimati', instant: '2026-12-09T11:00:00.000Z', expected: '2026-12-10' },
  { label: 'negative offset crosses UTC midnight', zone: 'America/Los_Angeles', instant: '2026-12-10T02:00:00.000Z', expected: '2026-12-09' },
  { label: 'same UTC and local day', zone: 'UTC', instant: '2026-12-09T12:00:00.000Z', expected: '2026-12-09' },
] as const) {
  test('D04.10d.1 persisted Cash receipt uses local civil date when ' + scenario.label, async () => fixture(async (path) => {
    const child = spawnSync(process.execPath, ['--require', 'tsx/cjs', '--input-type=commonjs', '-e', `
      const { DatabaseSync } = require('node:sqlite');
      const assert = require('node:assert/strict');
      const { createV10DevelopmentAccountComposition } = require('./src/platform/accounts/isolated-account-upgrade-orchestrator.ts');
      const path = ${JSON.stringify(path)};
      const open = async () => {
        const db = new DatabaseSync(path);
        return {
          exec: async sql => { db.exec(sql); },
          first: async (sql, params) => db.prepare(sql).get(...params) ?? null,
          all: async (sql, params) => db.prepare(sql).all(...params),
          run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
          close: async () => { db.close(); },
        };
      };
      (async () => {
        const owner = createV10DevelopmentAccountComposition(open, async work => work('INR'), () => new Date(${JSON.stringify(scenario.instant)}));
        assert.equal(await owner.initialize(), true);
        assert.equal(await owner.close(), true);
      })().catch(error => { console.error(error); process.exitCode = 1; });
    `], { cwd: process.cwd(), env: { ...process.env, TZ: scenario.zone }, encoding: 'utf8' });
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
    const state = physical(path);
    assert.equal(state.version, 10);
    assert.equal(state.records.accounts.length, 1);
    assert.equal(state.records.account_create_operations.length, 1);
    assert.equal(JSON.parse(String(state.records.account_create_operations[0].canonical_payload)).effectiveDate, scenario.expected);
    for (const [table, records] of Object.entries(state.records)) {
      if (table !== 'accounts' && table !== 'account_create_operations') assert.equal(records.length, 0, table);
    }
  }));
}

test('D04.10d.1 invalid injected local clock rejects before financial writes', async () => fixture(async (path, open, _stats, faults) => {
  raw(path, () => {});
  const before = physical(path), statements: string[] = [];
  faults.afterExec = sql => { statements.push(sql); };
  const owner = createV10DevelopmentAccountComposition(open, verifiedCurrency, () => new Date(Number.NaN));
  assert.equal(await owner.initialize(), false);
  assert.equal(statements.some(sql => sql === 'BEGIN IMMEDIATE' || /^PRAGMA user_version = /.test(sql)), false);
  assert.deepEqual(physical(path), before);
  assert.equal(await owner.close(), true);
}));

test('D04.10a existing empty V10 remains empty and indistinguishable recreated V0 gets one new lifecycle default', async () => fixture(async (path, open) => {
  const old = createSqliteDatabase(open, INVESTMENT_MIGRATIONS);
  await old.initialize(); await old.close();
  const empty = physical(path);
  const reopened = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(await reopened.initialize(), true);
  assert.deepEqual(integrated(reopened).value.rows, []);
  assert.equal(await reopened.close(), true);
  assert.deepEqual(physical(path), empty);
  rmSync(path);
  const recreated = createV10DevelopmentAccountComposition(open, verifiedCurrency);
  assert.equal(await recreated.initialize(), true);
  assert.deepEqual(integrated(recreated).value.rows, defaultCashRows);
  assert.equal(await recreated.close(), true);
  assert.equal(physical(path).records.account_create_operations.length, 1);
}));

for (const action of ['rename', 'archive'] as const) {
  test('D04.10a ' + action + ' followed by cold restart never reprovisions default', async () => fixture(async (path, open) => {
    const root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await root.initialize(), true);
    const value = integrated(root).value;
    const command = action === 'rename'
      ? { kind: 'cash.rename' as const, accountId: 'account:default-cash:v1', expectedName: 'Cash', name: 'Pocket' }
      : { kind: 'cash.archive' as const, accountId: 'account:default-cash:v1', expectedName: 'Cash' };
    assert.equal(await integrated(root).runtime.manageCash(command, value.revision), true);
    assert.equal(await root.close(), true);
    const before = physical(path), cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await cold.initialize(), true);
    assert.equal(integrated(cold).value.rows?.length, 1);
    assert.equal(integrated(cold).value.rows?.[0].account.name, action === 'rename' ? 'Pocket' : 'Cash');
    assert.equal(integrated(cold).value.rows?.[0].account.status, action === 'archive' ? 'archived' : 'active');
    assert.equal(await cold.close(), true);
    assert.deepEqual(physical(path), before);
    assert.equal(before.records.account_create_operations.length, 1);
  }));
}

for (const write of ['accounts', 'account_create_operations'] as const) {
  test('D04.10a failed ' + write + ' insert rolls back migrations, account and receipt', async () => fixture(async (path, open, _stats, faults) => {
    raw(path, () => {}); const before = physical(path);
    let injected = false;
    faults.afterRun = sql => {
      if (!injected && sql.startsWith('INSERT INTO ' + write + '(')) { injected = true; throw new Error('Simulated response loss'); }
    };
    const root = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await root.initialize(), false);
    assert.equal(injected, true);
    assert.deepEqual(physical(path), before);
    assert.equal(await root.close(), true);
    faults.afterRun = undefined;
    const cold = createV10DevelopmentAccountComposition(open, verifiedCurrency);
    assert.equal(await cold.initialize(), true);
    assert.deepEqual(integrated(cold).value.rows, defaultCashRows);
    assert.equal(await cold.close(), true);
    assert.equal(physical(path).records.account_create_operations.length, 1);
  }));
}

test('D04.10a delayed verified currency freezes the bootstrap snapshot and read errors leave V0 intact', async () => fixture(async (path, open, stats) => {
  let release!: () => void, selected: 'USD' | 'EUR' = 'USD';
  const wait = new Promise<void>(resolve => { release = resolve; });
  const root = createV10DevelopmentAccountComposition(open, async work => { const frozen = selected; await wait; return work(frozen); });
  const pending = root.initialize();
  await new Promise(resolve => setImmediate(resolve));
  selected = 'EUR';
  assert.notEqual(root.getSnapshot().status, 'runtime');
  release();
  assert.equal(await pending, true);
  assert.equal(integrated(root).value.rows?.[0].account.currency, 'USD');
  assert.equal(await root.close(), true);
  const before = physical(path);
  const cold = createV10DevelopmentAccountComposition(open, async () => { throw new Error('Preference read failed'); });
  assert.equal(await cold.initialize(), true); // Exact V10 does not need fresh-currency admission.
  assert.equal(await cold.close(), true); assert.deepEqual(physical(path), before);
  assert.equal(stats.peak, 1);
}));

test('D04.10a fresh currency read failure blocks without a financial write', async () => fixture(async (path, open) => {
  raw(path, () => {}); const before = physical(path);
  const root = createV10DevelopmentAccountComposition(open, async () => { throw new Error('Preference read failed'); });
  assert.equal(await root.initialize(), false);
  assert.deepEqual(physical(path), before);
  assert.equal(await root.close(), true);
}));

// D04.5d: display continuity is never an admission capability.
for (const lane of ['cash', 'bank'] as const) for (const kind of ['rename', 'archive'] as const) {
  test('D04.5d ' + lane + ' ' + kind + ' retains list/archived/group identity through delayed operation and verified readback', async () => fixture(async (path, open, stats, faults) => {
    await prepare(open, 10, 'acknowledged');
    const journal = createIsolatedSharedV10AccountOwner(open);
    try {
      await journal.initialize();
      await seed(journal, { ...common('zero-cash', '0'), kind: 'cash', openingAmount: '0' }, 'acknowledged');
      await seed(journal, { ...common('zero-bank', '0'), kind: 'bank', openingAmount: '0', paymentModes: [] }, 'acknowledged');
      await seed(journal, { ...common('prior-archived', '0'), kind: 'cash', openingAmount: '0' }, 'acknowledged');
    } finally { await journal.close(); }
    const root = createV10DevelopmentAccountComposition(open, verifiedCurrency); assert.equal(await root.initialize(), true);
    const runtime = integrated(root).runtime;
    assert.equal(await runtime.manageCash({ kind: 'cash.archive', accountId: 'prior-archived', expectedName: 'prior-archived' }, integrated(root).value.revision), true);
    const { binding } = managementBinding(root), preferences = defaultCurrencyPreferences(), scope = {};
    const initial = binding.display(root.getSnapshot(), preferences, scope); assert.ok(initial);
    const target = binding.capture(initial.value.list, lane, lane === 'cash' ? 'zero-cash' : 'zero-bank', alwaysFocused); assert.ok(target);
    let releaseFirst!: () => void, enterFirst!: () => void, releaseReadback!: () => void, enterReadback!: () => void;
    const firstWait = new Promise<void>(resolve => { releaseFirst = resolve; }), firstEntered = new Promise<void>(resolve => { enterFirst = resolve; });
    const readbackWait = new Promise<void>(resolve => { releaseReadback = resolve; }), readbackEntered = new Promise<void>(resolve => { enterReadback = resolve; });
    let first = true, changed = false, committed = false, readback = true, writes = 0;
    faults.afterRun = sql => { if (sql.includes('UPDATE accounts')) { changed = true; writes++; } };
    faults.afterExec = sql => { if (changed && sql === 'COMMIT') committed = true; };
    faults.awaitAll = async () => {
      if (first) { first = false; enterFirst(); await firstWait; }
      else if (committed && readback) { readback = false; enterReadback(); await readbackWait; }
    };
    const displays: Array<ReturnType<typeof binding.display>> = [];
    const unsubscribe = root.subscribe(() => displays.push(binding.display(root.getSnapshot(), preferences, scope)));
    const operation = binding.dispatch(target, kind, 'Renamed Synthetic', alwaysFocused, () => {}); assert.ok(operation);
    try {
      await firstEntered;
      const held = binding.display(root.getSnapshot(), preferences, scope); assert.ok(held?.retained);
      assert.equal(held.value, initial.value);
      assert.equal(held.value.list.model.archived.length, 1);
      assert.equal(binding.list(root.getSnapshot()), null);
      assert.equal(binding.currentTarget(target), false);
      assert.equal(binding.captureAdd(held.value.list, alwaysFocused), null);
      assert.equal(binding.dispatch(target, kind, 'Duplicate', alwaysFocused, () => assert.fail()), null);
      releaseFirst(); await readbackEntered;
      assert.equal(binding.display(root.getSnapshot(), preferences, scope)?.value, initial.value);
      assert.equal(binding.currentList(initial.value.list), false);
      releaseReadback(); assert.equal(await operation, true);
      const fresh = binding.display(root.getSnapshot(), preferences, scope); assert.ok(fresh && !fresh.retained);
      assert.notEqual(fresh.value.list, initial.value.list);
      assert.equal(displays.every(display => display !== null), true);
      assert.equal(writes, 1);
      assert.equal(fresh.value.list.model.archived.length + fresh.value.list.bankArchived.length, kind === 'archive' ? 2 : 1);
      assert.equal(binding.dispatch(target, kind, 'Duplicate', alwaysFocused, () => assert.fail()), null);
      assert.equal(stats.peak, 1);
    } finally { releaseFirst(); releaseReadback(); unsubscribe(); faults.awaitAll = undefined; faults.afterRun = undefined; faults.afterExec = undefined; }
    assert.equal(await root.close(), true);
  }));
}

for (const actionKind of ['add', 'edit', 'delete'] as const) {
  test('D04.5d Bank mode ' + actionKind + ' retains Detail until fresh history is verified and never reuses stale actions', async () => fixture(async (path, open, stats, faults) => {
    await prepare(open, 10, 'acknowledged'); const root = createV10DevelopmentAccountComposition(open, verifiedCurrency); assert.equal(await root.initialize(), true);
    const { binding } = detailBinding(root, 'bank'), verified = await detailRead(binding, root), preferences = defaultCurrencyPreferences(), scope = {};
    const initial = binding.display(root.getSnapshot(), verified, preferences, scope, false); assert.ok(initial);
    const modeId = verified.history.paymentModes[0].id;
    const action = actionKind === 'add' ? { kind: 'add' as const, name: 'Synthetic Cheque', modeKind: 'cheque' as const }
      : actionKind === 'edit' ? { kind: 'edit' as const, modeId, name: 'Renamed Mode', modeKind: 'upi' as const } : { kind: 'delete' as const, modeId };
    let release!: () => void, enter!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { enter = resolve; });
    let first = true, writes = 0;
    faults.awaitAll = async () => { if (first) { first = false; enter(); await wait; } };
    faults.afterRun = sql => { if (/^(INSERT INTO|UPDATE|DELETE FROM) bank_payment_modes/.test(sql.trim())) writes++; };
    const seen: Array<ReturnType<typeof binding.display>> = [];
    const unsubscribe = root.subscribe(() => seen.push(binding.display(root.getSnapshot(), null, preferences, scope, binding.eligible(root.getSnapshot()))));
    const operation = binding.dispatchMode(verified, action, alwaysFocused, () => {}); assert.ok(operation);
    try {
      await entered;
      assert.equal(binding.display(root.getSnapshot(), null, preferences, scope, false)?.value, initial.value);
      assert.equal(binding.modeTarget(verified), null);
      assert.equal(binding.dispatchMode(verified, action, alwaysFocused, () => assert.fail()), null);
    } finally { release(); }
    assert.equal(await operation, true); unsubscribe();
    // The controller starts the follow-up history read in the same render turn.
    assert.equal(binding.display(root.getSnapshot(), null, preferences, scope, true)?.value, initial.value);
    const ticket = binding.capture(root.getSnapshot(), alwaysFocused); assert.ok(ticket);
    let releaseHistory!: () => void, enterHistory!: () => void;
    const historyWait = new Promise<void>(resolve => { releaseHistory = resolve; }), historyEntered = new Promise<void>(resolve => { enterHistory = resolve; });
    first = true;
    faults.awaitAll = async () => { if (first) { first = false; enterHistory(); await historyWait; } };
    const read = binding.read(ticket, alwaysFocused, alwaysFocused);
    try {
      await historyEntered;
      assert.equal(binding.display(root.getSnapshot(), null, preferences, scope, true)?.value, initial.value);
      assert.equal(binding.modeIntent(verified, action), null);
    } finally { releaseHistory(); }
    const freshRead = await read; assert.ok(freshRead);
    const fresh = binding.display(root.getSnapshot(), freshRead, preferences, scope, false); assert.ok(fresh && !fresh.retained);
    assert.notEqual(fresh.value, initial.value);
    assert.equal(fresh.value.paymentModes?.length, actionKind === 'add' ? 2 : actionKind === 'delete' ? 0 : 1);
    assert.equal(writes, 1); assert.equal(stats.peak, 1);
    // All in-flight publications stay visible; final idle requires an explicit read phase.
    assert.equal(seen.every(display => display !== null), true);
    faults.awaitAll = undefined; faults.afterRun = undefined; assert.equal(await root.close(), true);
  }));
}

test('D04.5d uncertain Bank acknowledgement clears retained display and requires explicit recovery without replay', async () => fixture(async (path, open, _stats, faults) => {
  await prepare(open, 10, 'acknowledged'); const root = createV10DevelopmentAccountComposition(open, verifiedCurrency); assert.equal(await root.initialize(), true);
  const { adapter, binding } = managementBinding(root), preferences = defaultCurrencyPreferences(), scope = {};
  const initial = binding.display(root.getSnapshot(), preferences, scope); assert.ok(initial);
  const target = binding.capture(initial.value.list, 'bank', 'bank', alwaysFocused); assert.ok(target);
  let prior = root.getSnapshot();
  const unsubscribe = root.subscribe(() => { if (accountPresentationPending(root.getSnapshot())) prior = root.getSnapshot(); });
  faults.afterRun = sql => { if (sql.startsWith('DELETE FROM pending_bank_lifecycle')) throw new Error('Synthetic acknowledgement uncertainty'); };
  const result = binding.dispatch(target, 'rename', 'Renamed Once', alwaysFocused, () => {}); assert.ok(result); assert.equal(await result, true);
  assert.equal(binding.display(root.getSnapshot(), preferences, scope), null);
  assert.equal(binding.display(prior, preferences, scope), null);
  unsubscribe();
  assert.equal(binding.currentTarget(target), false);
  assert.equal(binding.dispatch(target, 'rename', 'Do not replay', alwaysFocused, () => assert.fail()), null);
  faults.afterRun = undefined;
  const inspect = adapter.dispatchRecovery(root.getSnapshot(), 'inspect', alwaysFocused, () => {}); assert.ok(inspect); assert.equal(await inspect, true);
  assert.equal(binding.display(root.getSnapshot(), preferences, scope), null);
  const acknowledge = adapter.dispatchRecovery(root.getSnapshot(), 'acknowledge', alwaysFocused, () => {}); assert.ok(acknowledge); assert.equal(await acknowledge, true);
  const fresh = binding.display(root.getSnapshot(), preferences, scope); assert.ok(fresh && !fresh.retained);
  assert.equal(fresh.value.list.bankActive.find(row => row.account.id === 'bank')?.account.name, 'Renamed Once');
  assert.equal(await root.close(), true);
}));

test('D04.5d currency, scene/focus invalidation and closed owners clear display during a delayed operation', async () => fixture(async (_path, open, _stats, faults) => {
  await prepare(open, 10, 'acknowledged'); const root = createV10DevelopmentAccountComposition(open, verifiedCurrency); assert.equal(await root.initialize(), true);
  let scene = true;
  const adapter = createIntegratedAccountScreenAdapter(root), entry = adapter.captureEntry(root.getSnapshot(), { kind: 'manage' }, alwaysFocused); assert.ok(entry);
  const binding = bindIntegratedManageAccounts(adapter, entry, () => scene); assert.ok(binding);
  const preferences = defaultCurrencyPreferences(), scope = {}, initial = binding.display(root.getSnapshot(), preferences, scope); assert.ok(initial);
  const target = binding.capture(initial.value.list, 'cash', 'preserved', alwaysFocused); assert.ok(target);
  let release!: () => void, enter!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { enter = resolve; });
  let first = true;
  faults.awaitAll = async () => { if (first) { first = false; enter(); await wait; } };
  const operation = binding.dispatch(target, 'rename', 'Synthetic Scoped', alwaysFocused, () => {}); assert.ok(operation);
  try {
    await entered;
    assert.equal(binding.display(root.getSnapshot(), { ...preferences }, scope), null);
    assert.equal(binding.display(root.getSnapshot(), preferences, scope), null);
    scene = false; assert.equal(binding.display(root.getSnapshot(), preferences, scope), null);
    scene = true; assert.equal(binding.display(root.getSnapshot(), preferences, null), null);
    assert.equal(binding.dispatch(target, 'rename', 'Stale', alwaysFocused, () => assert.fail()), null);
  } finally { release(); }
  assert.equal(await operation, true);
  assert.ok(binding.display(root.getSnapshot(), preferences, scope));
  faults.awaitAll = undefined; assert.equal(await root.close(), true);
  assert.equal(binding.display(root.getSnapshot(), preferences, scope), null);
}));

test('D04.5d Overview preserves verified groups through delayed refresh and blocks both retained and stale entry callbacks', async () => fixture(async (_path, open, _stats, faults) => {
  await prepare(open, 10, 'acknowledged'); const root = createV10DevelopmentAccountComposition(open, verifiedCurrency); assert.equal(await root.initialize(), true);
  const adapter = createIntegratedAccountScreenAdapter(root), preferences = defaultCurrencyPreferences(), scope = {};
  const continuity = createAccountPresentationContinuity<AccountOverview>(); let entries = 0;
  const options = { preferences, scope, continuity, isCurrencyCurrent: alwaysFocused, isFocused: alwaysFocused,
    gate: createSettingsNavigationGate(), tap: () => {}, refreshing: false, onPullRefresh: () => {}, onEntry: () => { entries++; } };
  const before = buildIntegratedAccountOverviewPresentation(adapter, root.getSnapshot(), options); assert.ok(before.overview);
  let release!: () => void, enter!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; }), entered = new Promise<void>(resolve => { enter = resolve; });
  let first = true;
  faults.awaitAll = async () => { if (first) { first = false; enter(); await wait; } };
  const operation = integrated(root).runtime.refresh();
  try {
    await entered;
    const held = buildIntegratedAccountOverviewPresentation(adapter, root.getSnapshot(), options);
    assert.equal(held.overview, before.overview); assert.equal(held.processing, true); assert.equal(held.message, null);
    assert.equal(held.addDisabled, true); held.onAdd(); before.onAdd(); held.onOpenAccount('preserved');
    assert.equal(entries, 0);
    const changedCurrency = buildIntegratedAccountOverviewPresentation(adapter, root.getSnapshot(), { ...options, preferences: { ...preferences } });
    assert.equal(changedCurrency.overview, null);
  } finally { release(); }
  assert.equal(await operation, true);
  const fresh = buildIntegratedAccountOverviewPresentation(adapter, root.getSnapshot(), options);
  assert.ok(fresh.overview); assert.equal(fresh.processing, false); assert.equal(fresh.addDisabled, false);
  faults.awaitAll = undefined; assert.equal(await root.close(), true);
}));
