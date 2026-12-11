import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import { createProcessExclusiveConnectionOpener, retireIsolatedSyntheticV3ForRestart } from '../../src/data/sqlite/native-database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { createSyntheticAccountsOwner, createIsolatedV5SyntheticAccountsOwner } from '../../src/platform/accounts/synthetic-accounts-owner';
import { createIsolatedV10AccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { createGuardedSharedAccountDatabase, createGuardedSharedV4AccountDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { createSharedAccountJournal, createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { prepareBankManagementIntent } from '../../src/features/accounts/bank-management-intent';
import { prepareCashManagementIntent } from '../../src/features/accounts/cash-management-intent';
import { getSavedBankModeTarget, prepareSavedBankModeIntent, type SavedModeAction } from '../../src/features/accounts/saved-bank-mode-intent';
import { buildAccountOverview } from '../../src/features/accounts/account-overview';
import { canRecoverAccount, dispatchAccountRecovery, getAccountRecovery } from '../../src/features/accounts/account-recovery-presentation';
import type { BankCreateCommand } from '../../src/domain/accounts/bank/create-command';
import type { BankLifecycleCommand } from '../../src/domain/accounts/bank/lifecycle-command';
import { createAccountSetupSession, updateAccountSetup } from '../../src/features/accounts/account-setup-session';
import { sharedFormContext } from '../../src/features/accounts/application/shared-account-form';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';

type Owner = ReturnType<typeof createSyntheticAccountsOwner>;
const clock = () => new Date('2026-12-08T08:00:00.000Z');
const prefs = defaultCurrencyPreferences();
function form(group: 'cash' | 'bank', amount: string, name: string) {
  let s = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group }, prefs);
  s = updateAccountSetup(s, { type: 'name', group, formRevision: s.formRevision, value: name }, prefs);
  s = updateAccountSetup(s, { type: 'amount', group, currency: 'INR', formRevision: s.formRevision,
    moneyRevision: s.moneyRevisions[group], value: amount }, prefs);
  if (group === 'bank') {
    s = updateAccountSetup(s, { type: 'mode', action: { type: 'open' } }, prefs);
    const key = s.bankModes.editor!.key;
    s = updateAccountSetup(s, { type: 'mode', action: { type: 'kind', key, value: 'upi' } }, prefs);
    s = updateAccountSetup(s, { type: 'mode', action: { type: 'name', key, value: 'Synthetic UPI' } }, prefs);
    s = updateAccountSetup(s, { type: 'mode', action: { type: 'apply', key } }, prefs);
  }
  return sharedFormContext(s, ['INR'], 1, true);
}
async function fixture(work: (open: () => Promise<SqliteDriver>, stats: { opens: number; active: number; peak: number }, path: string) => Promise<void>) {
  const directory = mkdtempSync(join(tmpdir(), 'tk-owner-v3-'));
  const path = join(directory, 'synthetic.db');
  const stats = { opens: 0, active: 0, peak: 0 };
  const handles = new Set<DatabaseSync>();
  async function open(): Promise<SqliteDriver> {
    assert.equal(stats.active, 0, 'no overlapping owner handles');
    const db = new DatabaseSync(path);
    handles.add(db); stats.opens++; stats.active++; stats.peak = Math.max(stats.peak, stats.active);
    return {
      exec: async sql => { db.exec(sql); },
      first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
      all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
      run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }),
      close: async () => { db.close(); handles.delete(db); stats.active--; },
    };
  }
  try { await work(open, stats, path); }
  finally { for (const db of handles) db.close(); rmSync(directory, { recursive: true, force: true }); }
}
function shared(owner: Owner) {
  const snapshot = owner.getSnapshot();
  assert.equal(snapshot.status, 'shared');
  if (snapshot.status !== 'shared') throw new Error('Expected shared owner');
  return snapshot;
}
function legacy(owner: Owner) {
  const snapshot = owner.getSnapshot();
  assert.equal(snapshot.status, 'legacy-recovery');
  if (snapshot.status !== 'legacy-recovery') throw new Error('Expected legacy recovery owner');
  return snapshot;
}
async function save(owner: Owner, group: 'cash' | 'bank', amount: string, name: string) {
  const { runtime } = shared(owner);
  const context = form(group, amount, name);
  const lease = runtime.attachEditor(() => context);
  assert.ok(lease);
  assert.equal(await lease.save(context), true);
  const saved = runtime.getSnapshot().editor;
  assert.equal(saved?.status, 'saved');
  assert.ok(saved?.accountId);
  assert.equal(lease.release(), true);
  return saved.accountId;
}
function rawVersion(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try { return db.prepare('PRAGMA user_version').get()?.user_version; } finally { db.close(); }
}
const v2Command: CashCreateCommand = {
  kind: 'cash', accountId: 'legacy-cash', operationKey: 'legacy-create', name: 'Legacy synthetic Cash', currency: 'INR',
  openingAmount: '12.50', effectiveDate: '2026-12-08',
  opening: { eventId: 'legacy-opening', entryId: 'legacy-entry', operationKey: 'legacy-opening-operation', recordedAt: '2026-12-08T08:00:00.000Z' },
};
async function seed(open: () => Promise<SqliteDriver>, state: 'prepared' | 'committed' | 'acknowledged') {
  const db = createSqliteDatabase(open, CASH_JOURNAL_MIGRATIONS);
  try {
    const journal = createCashJournal(db);
    await journal.stage(v2Command);
    if (state !== 'prepared') await journal.commit(v2Command);
    if (state === 'acknowledged') await journal.acknowledge(v2Command);
  } finally { await db.close(); }
}

test('fresh explicit owner opens lazily, saves mixed accounts and reads exact Bank history after restart', async () => fixture(async (open, stats, path) => {
  const owner = createSyntheticAccountsOwner(open, clock);
  assert.equal(stats.opens, 0);
  assert.equal(owner.getSnapshot().status, 'idle');
  assert.equal(await owner.initialize(), true);
  assert.equal(stats.opens, 1);
  const bankId = await save(owner, 'bank', '-12.34', 'Synthetic Bank');
  const cashId = await save(owner, 'cash', '', 'Synthetic Cash');
  const history = await owner.readHistory(bankId);
  assert.equal(history?.balance.minorUnits, -1234);
  assert.equal(history?.movements.length, 1);
  assert.equal(history?.paymentModes[0]?.name, 'Synthetic UPI');
  assert.equal(history?.paymentModes[0]?.kind, 'upi');
  const { management } = shared(owner);
  const first = management.list.getSnapshot();
  assert.equal(first.read.model?.active[0]?.account.id, cashId);
  assert.equal(first.read.model?.active.length, 1);
  assert.equal(await management.manage({ kind: 'cash.rename', accountId: cashId, expectedName: 'Synthetic Cash', name: 'Renamed Cash' }, first.revision), true);
  const renamed = management.list.getSnapshot();
  assert.equal(renamed.read.model?.active[0]?.account.name, 'Renamed Cash');
  assert.deepEqual(renamed.management, { status: 'settled', outcome: 'updated', refresh: 'success' });
  assert.equal(await management.manage({ kind: 'cash.archive', accountId: cashId, expectedName: 'Renamed Cash' }, renamed.revision), true);
  assert.equal(management.list.getSnapshot().read.model?.archived[0]?.account.id, cashId);
  assert.equal(await owner.readHistory(cashId), null);
  assert.equal(await owner.close(), true);
  assert.equal(stats.active, 0);
  assert.equal(rawVersion(path), 3);
  const restarted = createSyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await restarted.initialize(), true);
    assert.deepEqual(await restarted.readHistory(bankId), history);
    assert.equal(shared(restarted).value.rows?.length, 2);
    assert.equal(shared(restarted).management.list.getSnapshot().read.model?.archived.length, 1);
    assert.equal(stats.peak, 1);
  } finally { await restarted.close(); }
}));

test('real V3 owner retires runtime and connection before the restart boundary', async () => fixture(async (open, stats) => {
  const scope = {};
  let guardedOpen!: () => Promise<SqliteDriver>;
  const owner = createSyntheticAccountsOwner(() => guardedOpen(), clock);
  guardedOpen = createProcessExclusiveConnectionOpener(open, { runtime: scope, version: 'v3', owner });
  assert.equal(await owner.initialize(), true);
  const accountId = await save(owner, 'cash', '12.00', 'Before Restart');
  const { runtime, management } = shared(owner);
  const staleManager = createGuardedSharedAccountDatabase(guardedOpen);
  const snapshot = management.list.getSnapshot();
  assert.equal(await retireIsolatedSyntheticV3ForRestart(owner, scope), true);
  assert.equal(stats.active, 0);
  assert.equal(runtime.getSnapshot().status, 'closed');
  assert.equal(owner.getSnapshot().status, 'closed');
  assert.equal(await owner.initialize(), false);
  assert.equal(await management.manage({ kind: 'cash.rename', accountId, expectedName: 'Before Restart', name: 'Stale' }, snapshot.revision), false);
  await assert.rejects(staleManager.initialize(), error => error instanceof Error && /unusable/.test(error.message));
  assert.equal(stats.peak, 1);
}));

test('guarded V3 owner preserves prepared legacy recovery and checkpoint handoff', async () => fixture(async (open, stats, path) => {
  await seed(open, 'prepared');
  const runtime = {};
  let ownedOpen!: () => Promise<SqliteDriver>;
  const owner = createSyntheticAccountsOwner(() => ownedOpen(), clock);
  ownedOpen = createProcessExclusiveConnectionOpener(open, { runtime, version: 'v3', owner });
  assert.equal(await owner.initialize(), true);
  const pending = legacy(owner);
  assert.equal(pending.recovery.status, 'prepared');
  assert.equal(await owner.recoverLegacy('cancel', pending.recovery), true);
  assert.equal(shared(owner).value.rows?.length, 0);
  assert.equal(await owner.close(), true);
  assert.equal(rawVersion(path), 3);
  assert.equal(stats.active, 0);
  assert.equal(stats.peak, 1);
}));

test('retired populated V3 transitions only after restart to guarded V10 and reopens populated', async () => fixture(async (rawOpen, stats, path) => {
  const v3Runtime = {};
  let v3Open!: () => Promise<SqliteDriver>;
  const v3 = createSyntheticAccountsOwner(() => v3Open(), clock);
  v3Open = createProcessExclusiveConnectionOpener(rawOpen, { runtime: v3Runtime, version: 'v3', owner: v3 });
  assert.equal(await v3.initialize(), true);
  const cashId = await save(v3, 'cash', '12.00', 'Retained Cash');
  const bankId = await save(v3, 'bank', '-2.50', 'Retained Bank');
  assert.equal(await retireIsolatedSyntheticV3ForRestart(v3, v3Runtime), true);
  assert.equal(stats.active, 0);
  assert.equal(rawVersion(path), 3);

  const v10Runtime = {};
  let v10Open!: () => Promise<SqliteDriver>;
  const v10 = createIsolatedV10AccountComposition(() => v10Open(), clock);
  v10Open = createProcessExclusiveConnectionOpener(rawOpen, { runtime: v10Runtime, version: 'v10', owner: v10 });
  assert.equal(await v10.initialize(), true);
  const ready = v10.getSnapshot();
  assert.equal(ready.status, 'runtime');
  if (ready.status !== 'runtime') throw new Error('Expected V10 runtime');
  assert.deepEqual(ready.value.rows?.map(row => row.account.id).sort(), [bankId, cashId].sort());
  assert.equal((await ready.runtime.readHistory(bankId, ready.value.revision))?.balance.minorUnits, -250);
  assert.equal(await v10.close(), true);
  assert.equal(rawVersion(path), 10);

  const reopenedRuntime = {};
  let reopenedOpen!: () => Promise<SqliteDriver>;
  const reopened = createIsolatedV10AccountComposition(() => reopenedOpen(), clock);
  reopenedOpen = createProcessExclusiveConnectionOpener(rawOpen, { runtime: reopenedRuntime, version: 'v10', owner: reopened });
  assert.equal(await reopened.initialize(), true);
  const view = reopened.getSnapshot();
  assert.equal(view.status, 'runtime');
  if (view.status !== 'runtime') throw new Error('Expected reopened V10 runtime');
  assert.deepEqual(view.value.rows?.map(row => row.account.id).sort(), [bankId, cashId].sort());
  assert.equal((await view.runtime.readHistory(cashId, view.value.revision))?.balance.minorUnits, 1200);
  assert.equal(await reopened.close(), true);
  assert.equal(stats.active, 0);
  assert.equal(stats.peak, 1);
}));

test('prepared legacy slot permits only explicit recovery, then same-file V3 after cancel', async () => fixture(async (open, stats, path) => {
  await seed(open, 'prepared');
  const owner = createSyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), true);
    const pending = legacy(owner);
    assert.equal(pending.recovery.status, 'prepared');
    assert.equal(pending.runtime, null);
    assert.equal(await owner.initialize(), false);
    await assert.rejects(owner.readHistory(v2Command.accountId));
    assert.equal(await owner.recoverLegacy('acknowledge', pending.recovery), false);
    const presented = getAccountRecovery(pending);
    assert.equal(presented?.lane, 'legacy');
    assert.match(presented?.title ?? '', /V2/);
    let taps = 0;
    assert.equal(dispatchAccountRecovery(owner, pending, 'acknowledge', () => taps++), null);
    assert.equal(await dispatchAccountRecovery(owner, pending, 'cancel', () => taps++), true);
    assert.equal(taps, 1);
    assert.equal(shared(owner).value.rows?.length, 0);
    assert.equal(await owner.recoverLegacy('resume', pending.recovery), false);
    await save(owner, 'bank', '', 'Zero Bank');
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
  assert.equal(rawVersion(path), 3);
}));

test('prepared V2 resume preserves original Cash command and waits for acknowledgement before V3', async () => fixture(async (open, stats, path) => {
  await seed(open, 'prepared');
  const owner = createSyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), true);
    const prepared = legacy(owner);
    assert.equal(await owner.recoverLegacy('resume', prepared.recovery), true);
    const committed = legacy(owner);
    assert.equal(committed.recovery.status, 'committed');
    assert.equal(await owner.recoverLegacy('resume', prepared.recovery), false);
    assert.equal(await owner.recoverLegacy('cancel', committed.recovery), false);
    assert.equal(await owner.recoverLegacy('acknowledge', committed.recovery), true);
    assert.equal(shared(owner).value.rows?.[0]?.account.id, v2Command.accountId);
    assert.equal((await owner.readHistory(v2Command.accountId))?.balance.minorUnits, 1250);
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
  assert.equal(rawVersion(path), 3);
}));

test('committed V2 startup never posts again and requires acknowledgement before migration', async () => fixture(async (open, stats, path) => {
  await seed(open, 'committed');
  const owner = createSyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), true);
    const committed = legacy(owner);
    assert.equal(committed.recovery.status, 'committed');
    assert.equal(await owner.recoverLegacy('inspect', committed.recovery), true);
    assert.equal(await owner.recoverLegacy('acknowledge', committed.recovery), false);
    assert.equal(await owner.recoverLegacy('acknowledge', legacy(owner).recovery), true);
    const rows = shared(owner).value.rows;
    assert.equal(rows?.length, 1);
    assert.equal(rows?.[0]?.account.id, v2Command.accountId);
    assert.equal((await owner.readHistory(v2Command.accountId))?.movements.length, 1);
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
  assert.equal(rawVersion(path), 3);
}));

test('invalid V2 schema fails closed without recovery-only fallback, mutation or a second connection', async () => fixture(async (open, stats, path) => {
  await seed(open, 'acknowledged');
  const tampered = new DatabaseSync(path);
  tampered.exec('CREATE TABLE unexpected_table (id TEXT PRIMARY KEY)');
  tampered.close();
  const before = stats.opens;
  const owner = createSyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), false);
    assert.equal(owner.getSnapshot().status, 'error');
    assert.equal(stats.opens, before + 1);
    assert.equal(stats.active, 0);
    assert.equal(rawVersion(path), 2);
    await assert.rejects(owner.readHistory(v2Command.accountId));
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
}));


const priorBank: BankCreateCommand = { kind: 'bank', accountId: 'prior-bank', name: 'Prior synthetic Bank', currency: 'INR',
  operationKey: 'prior-bank-create', openingAmount: '0.00', effectiveDate: '2026-12-08', opening: null,
  paymentModes: [{ id: 'prior-upi', name: 'Prior UPI', kind: 'upi' }] };
const renamePrior: BankLifecycleCommand = { kind: 'bank.rename', accountId: priorBank.accountId, expectedRevision: 0,
  operationKey: 'prior-bank-rename', name: 'Renamed Bank' };
function priorRecovery(owner: Owner) {
  const value = owner.getSnapshot();
  if (value.status !== 'prior-create-recovery') throw new Error('Expected prior shared recovery');
  return value;
}

test('isolated V5 owner is lazy and reuses one manager/runtime for Cash, Bank, lifecycle, history and restart; live factory never upgrades it', async () => fixture(async (open, stats, path) => {
  const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
  assert.equal(stats.opens, 0);
  let bankId = '';
  try {
    assert.equal(await owner.initialize(), true);
    assert.equal(stats.opens, 1);
    bankId = await save(owner, 'bank', '', 'Synthetic Bank');
    await save(owner, 'cash', '12.50', 'Synthetic Cash');
    const { runtime, value } = shared(owner);
    const command = { ...renamePrior, accountId: bankId };
    const editor = runtime.attachEditor(() => form('cash', '', 'Other'));
    assert.ok(editor);
    assert.equal(await runtime.manageBank(command, value.revision), false);
    assert.equal(editor.release(), true);
    assert.equal(await runtime.manageBank(command, runtime.getSnapshot().revision), true);
    assert.equal(runtime.getSnapshot().bankManagement?.status, 'settled');
    const history = await owner.readHistory(bankId);
    assert.equal(history?.account.name, 'Renamed Bank');
    assert.equal(history?.bankRevision, 1);
    assert.equal(history?.paymentModes[0].name, 'Synthetic UPI');
    assert.equal(stats.opens, 1);
  } finally { assert.equal(await owner.close(), true); }
  assert.equal(rawVersion(path), 5);
  const live = createSyntheticAccountsOwner(open, clock);
  try { assert.equal(await live.initialize(), false); assert.equal(live.getSnapshot().status, 'error'); }
  finally { await live.close(); }
  assert.equal(rawVersion(path), 5);
  const restarted = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await restarted.initialize(), true);
    assert.equal((await restarted.readHistory(bankId))?.account.name, 'Renamed Bank');
    assert.equal(shared(restarted).value.rows?.length, 2);
    assert.equal(stats.peak, 1);
  } finally { await restarted.close(); }
}));

test('isolated V5 owner resolves exact V2 prepared Cash then migrates without losing opening evidence', async () => fixture(async (open, stats, path) => {
  await seed(open, 'prepared');
  const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), true);
    const prepared = legacy(owner);
    assert.equal(prepared.recovery.status, 'prepared');
    assert.equal(await owner.recoverLegacy('resume', prepared.recovery), true);
    const committed = legacy(owner);
    assert.equal(committed.recovery.status, 'committed');
    assert.equal(await owner.recoverLegacy('cancel', committed.recovery), false);
    assert.equal(await owner.recoverLegacy('acknowledge', committed.recovery), true);
    assert.equal((await owner.readHistory(v2Command.accountId))?.balance.minorUnits, 1250);
    assert.equal((await owner.readHistory(v2Command.accountId))?.movements.length, 1);
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
  assert.equal(rawVersion(path), 5);
}));

for (const version of [3,4] as const) {
  for (const phase of ['prepared','committed'] as const) {
    test('V5 owner exposes only prior V' + version + ' ' + phase + ' recovery, closes before migration and rejects stale actions', async () => fixture(async (open, stats, path) => {
      const old = version === 3 ? createGuardedSharedAccountDatabase(open) : createGuardedSharedV4AccountDatabase(open);
      const journal = version === 3 ? createSharedAccountJournal(old) : createSharedV4AccountJournal(old);
      try { await journal.stage(priorBank); if (phase === 'committed') await journal.commit(priorBank); }
      finally { await old.close(); }
      const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
      try {
        assert.equal(await owner.initialize(), true);
        const pending = priorRecovery(owner);
        assert.equal(pending.runtime, null);
        assert.equal(pending.version, version);
        assert.equal(pending.recovery.status, phase);
        assert.equal(await owner.initialize(), false);
        await assert.rejects(owner.readHistory(priorBank.accountId));
        const presented = getAccountRecovery(pending);
        assert.equal(presented?.lane, 'prior-create');
        assert.match(presented?.title ?? '', new RegExp('V' + version));
        let taps = 0;
        assert.equal(await dispatchAccountRecovery(owner, pending, 'inspect', () => taps++), true);
        assert.equal(dispatchAccountRecovery(owner, pending, 'cancel', () => taps++), null);
        if (phase === 'prepared') {
          assert.equal(await dispatchAccountRecovery(owner, priorRecovery(owner), 'resume', () => taps++), true);
        }
        assert.equal(priorRecovery(owner).recovery.status, 'committed');
        assert.equal(dispatchAccountRecovery(owner, priorRecovery(owner), 'cancel', () => taps++), null);
        assert.equal(await dispatchAccountRecovery(owner, priorRecovery(owner), 'acknowledge', () => taps++), true);
        assert.equal(taps, phase === 'prepared' ? 3 : 2);
        const history = await owner.readHistory(priorBank.accountId);
        assert.equal(history?.account.name, priorBank.name);
        assert.equal(history?.bankRevision, 0);
        assert.deepEqual(history?.paymentModes, priorBank.paymentModes);
        assert.equal(await owner.recoverPriorCreate('resume', pending.recovery), false);
        assert.equal(stats.peak, 1);
      } finally { await owner.close(); }
      assert.equal(rawVersion(path), 5);
    }));
  }
}

for (const phase of ['prepared','committed'] as const) {
  test('V5 owner restart observes ' + phase + ' lifecycle before admitting any writes or history', async () => fixture(async (open, stats, path) => {
    const db = createGuardedSharedV5AccountDatabase(open);
    try {
      const journal = createSharedV5AccountJournal(db);
      await journal.stage(priorBank); await journal.commit(priorBank); await journal.list(); await journal.acknowledge(priorBank);
      const lifecycle = createBankLifecycleJournal(db);
      await lifecycle.stage(renamePrior);
      if (phase === 'committed') await lifecycle.commit(renamePrior);
    } finally { await db.close(); }
    const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
    try {
      assert.equal(await owner.initialize(), true);
      const { runtime, value } = shared(owner);
      assert.equal(value.status, 'recovering');
      assert.equal(value.bankRecovery?.status, phase);
      assert.equal(value.rows, null);
      assert.equal(runtime.attachEditor(() => form('cash', '', 'Blocked')), null);
      await assert.rejects(owner.readHistory(priorBank.accountId));
      const pending = owner.getSnapshot();
      const presented = getAccountRecovery(pending);
      assert.equal(presented?.lane, 'bank');
      assert.equal(presented?.status, phase);
      assert.match(presented?.message ?? '', /Rename Bank to "Renamed Bank"/);
      let taps = 0;
      if (phase === 'prepared') {
        assert.equal(dispatchAccountRecovery(owner, pending, 'acknowledge', () => taps++), null);
        const resuming = dispatchAccountRecovery(owner, pending, 'resume', () => taps++);
        assert.ok(resuming);
        assert.equal(dispatchAccountRecovery(owner, pending, 'resume', () => taps++), null);
        assert.equal(getAccountRecovery(owner.getSnapshot())?.blocked, true);
        assert.equal(await resuming, true);
      }
      const committed = owner.getSnapshot();
      assert.equal(getAccountRecovery(committed)?.status, 'committed');
      assert.equal(dispatchAccountRecovery(owner, committed, 'cancel', () => taps++), null);
      assert.equal(await dispatchAccountRecovery(owner, committed, 'acknowledge', () => taps++), true);
      assert.equal(taps, phase === 'prepared' ? 2 : 1);
      assert.equal(getAccountRecovery(owner.getSnapshot()), null);
      assert.equal((await owner.readHistory(priorBank.accountId))?.account.name, 'Renamed Bank');
      assert.equal(stats.peak, 1);
    } finally { await owner.close(); }
    assert.equal(rawVersion(path), 5);
  }));
}

test('failed close of deferred V5 manager is terminal and never opens a recovery manager', async () => fixture(async (open, stats, path) => {
  await seed(open, 'prepared');
  const before = stats.opens;
  const owner = createIsolatedV5SyntheticAccountsOwner(async () => {
    const connection = await open();
    return { ...connection, async close() { await connection.close(); throw new Error('Synthetic ambiguous close'); } };
  }, clock);
  assert.equal(await owner.initialize(), false);
  const state = owner.getSnapshot();
  assert.equal(state.status, 'error');
  if (state.status !== 'error') throw new Error('Expected terminal owner');
  assert.equal(state.retryable, false);
  assert.equal(await owner.initialize(), false);
  assert.equal(stats.opens, before + 1);
  assert.equal(stats.active, 0);
  assert.equal(rawVersion(path), 2);
}));

test('V5 owner refuses corrupt prior schema without fallback or migration', async () => fixture(async (open, stats, path) => {
  const old = createGuardedSharedAccountDatabase(open);
  try { await createSharedAccountJournal(old).stage(priorBank); } finally { await old.close(); }
  const raw = new DatabaseSync(path);
  try { raw.exec('CREATE TABLE unexpected_table (id TEXT PRIMARY KEY)'); } finally { raw.close(); }
  const before = stats.opens;
  const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), false);
    assert.equal(owner.getSnapshot().status, 'error');
    assert.equal(stats.opens, before + 1);
    assert.equal(stats.active, 0);
    assert.equal(rawVersion(path), 3);
  } finally { await owner.close(); }
}));


test('isolated V5 Manage Accounts confirms Bank rename/archive with owner identity and rejects stale or double actions', async () => fixture(async (open, stats, path) => {
  const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    await owner.initialize();
    const id = await save(owner, 'bank', '', 'Synthetic Bank');
    const signed = await save(owner, 'bank', '-12.34', 'Signed Bank');
    const { runtime } = shared(owner);
    const current = runtime.getSnapshot();
    const row = current.rows?.find(item => item.account.id === id);
    assert.ok(row);
    const target = { row, revision: current.revision };
    const intent = prepareBankManagementIntent(target, current, 'rename', '  Renamed  ');
    assert.ok(intent);
    const first = runtime.manageBankMetadata(intent, target.revision);
    assert.equal(await runtime.manageBankMetadata(intent, target.revision), false);
    assert.equal(await first, true);
    assert.deepEqual(runtime.getSnapshot().bankManagement, { status: 'settled', outcome: 'updated' });
    assert.equal(await runtime.manageBankMetadata(intent, target.revision), false);
    const after = runtime.getSnapshot();
    const signedRow = after.rows?.find(item => item.account.id === signed);
    assert.ok(signedRow);
    assert.equal(prepareBankManagementIntent({ row: signedRow, revision: after.revision }, after, 'archive', ''), null);
    assert.equal(await runtime.manageBankMetadata({ kind: 'bank.archive', accountId: signed, expectedRevision: 0 }, after.revision), false);
    const renamed = after.rows?.find(item => item.account.id === id);
    assert.ok(renamed);
    assert.equal(renamed.account.name, 'Renamed');
    assert.equal(renamed.bankRevision, 1);
    const archive = prepareBankManagementIntent({ row: renamed, revision: after.revision }, after, 'archive', '');
    assert.ok(archive);
    assert.equal(await runtime.manageBankMetadata(archive, after.revision), true);
    assert.equal(await owner.readHistory(id), null);
    const archived = runtime.getSnapshot().rows?.find(item => item.account.id === id);
    assert.equal(archived?.account.status, 'archived');
    assert.deepEqual(archived?.paymentModes, row.paymentModes);
    assert.equal(archived?.bankRevision, 2);
    assert.equal((await owner.readHistory(signed))?.balance.minorUnits, -1234);
  } finally { assert.equal(await owner.close(), true); }
  const restarted = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    await restarted.initialize();
    assert.equal(shared(restarted).value.rows?.find(item => item.account.name === 'Renamed')?.account.status, 'archived');
    assert.equal(stats.peak, 1);
    assert.equal(rawVersion(path), 5);
  } finally { await restarted.close(); }
}));

test('live V3 Manage Accounts Bank remains read-only without lifecycle metadata', async () => fixture(async (open, stats, path) => {
  const owner = createSyntheticAccountsOwner(open, clock);
  try {
    await owner.initialize();
    const id = await save(owner, 'bank', '', 'V3 Bank');
    const { runtime, value } = shared(owner);
    const row = value.rows?.find(item => item.account.id === id);
    assert.ok(row);
    assert.equal(value.bankManagement, undefined);
    assert.equal(row.bankRevision, undefined);
    assert.equal(prepareBankManagementIntent({ row, revision: value.revision }, value, 'rename', 'Blocked'), null);
    assert.equal(await runtime.manageBankMetadata({ kind: 'bank.rename', accountId: id, expectedRevision: 0, name: 'Blocked' }, value.revision), false);
    assert.equal((await owner.readHistory(id))?.account.name, 'V3 Bank');
    assert.equal(rawVersion(path), 3);
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
}));


for (const version of [3, 5] as const) {
  test('Account recovery presentation dispatches current V' + version + ' shared Save without opening a new editor', async () => fixture(async (open, stats, path) => {
    const db = version === 3 ? createGuardedSharedAccountDatabase(open) : createGuardedSharedV5AccountDatabase(open);
    const journal = version === 3 ? createSharedAccountJournal(db) : createSharedV5AccountJournal(db);
    try { await journal.stage(priorBank); } finally { await db.close(); }
    const owner = version === 3 ? createSyntheticAccountsOwner(open, clock) : createIsolatedV5SyntheticAccountsOwner(open, clock);
    try {
      assert.equal(await owner.initialize(), true);
      const pending = shared(owner);
      const presented = getAccountRecovery(pending);
      assert.equal(presented?.lane, 'create');
      assert.equal(presented?.status, 'prepared');
      assert.ok(presented);
      assert.equal(canRecoverAccount(presented, 'inspect'), true);
      assert.equal(canRecoverAccount(presented, 'resume'), true);
      assert.equal(canRecoverAccount(presented, 'cancel'), true);
      assert.equal(canRecoverAccount(presented, 'acknowledge'), false);
      assert.equal(pending.runtime.attachEditor(() => form('cash', '', 'Blocked')), null);
      let taps = 0;
      assert.equal(await dispatchAccountRecovery(owner, pending, 'resume', () => taps++), true);
      assert.equal(dispatchAccountRecovery(owner, pending, 'resume', () => taps++), null);
      assert.equal(getAccountRecovery(owner.getSnapshot())?.status, 'committed');
      assert.equal(await dispatchAccountRecovery(owner, owner.getSnapshot(), 'acknowledge', () => taps++), true);
      assert.equal(taps, 2);
      assert.equal(getAccountRecovery(owner.getSnapshot()), null);
      assert.equal((await owner.readHistory(priorBank.accountId))?.account.name, priorBank.name);
      assert.equal(stats.peak, 1);
    } finally { await owner.close(); }
    assert.equal(rawVersion(path), version);
  }));
}

test('Bank recovery presentation permits inspect only for unknown, denies conflicting/busy evidence and cancels only prepared change', async () => fixture(async (open, stats, path) => {
  const db = createGuardedSharedV5AccountDatabase(open);
  const command: BankLifecycleCommand = { kind: 'bank.mode.delete', accountId: priorBank.accountId, expectedRevision: 0,
    operationKey: 'recovery-delete', modeId: 'prior-upi' };
  try {
    const journal = createSharedV5AccountJournal(db);
    await journal.stage(priorBank); await journal.commit(priorBank); await journal.list(); await journal.acknowledge(priorBank);
    await createBankLifecycleJournal(db).stage(command);
  } finally { await db.close(); }
  const owner = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await owner.initialize(), true);
    const pending = shared(owner);
    const presented = getAccountRecovery(pending);
    assert.ok(presented);
    assert.equal(presented.status, 'prepared');
    assert.match(presented.message, /Delete payment mode/);
    assert.match(presented.message, /prior-upi/);
    const unknown = getAccountRecovery({ ...pending, value: { ...pending.value, bankRecovery: { status: 'unknown' } } });
    assert.ok(unknown);
    assert.equal(canRecoverAccount(unknown, 'inspect'), true);
    for (const action of ['resume', 'cancel', 'acknowledge'] as const) assert.equal(canRecoverAccount(unknown, action), false);
    const blocked = getAccountRecovery({ ...pending, value: { ...pending.value, busy: true } });
    const conflict = getAccountRecovery({ ...pending, value: { ...pending.value, recovery: { status: 'unknown' } } });
    assert.ok(blocked && conflict);
    assert.equal(conflict.lane, 'conflict');
    for (const state of [blocked, conflict]) for (const action of ['inspect','resume','cancel','acknowledge'] as const) {
      assert.equal(canRecoverAccount(state, action), false);
    }
    let taps = 0;
    assert.equal(dispatchAccountRecovery(owner, { ...pending }, 'cancel', () => taps++), null);
    assert.equal(await dispatchAccountRecovery(owner, pending, 'cancel', () => taps++), true);
    assert.equal(taps, 1);
    assert.equal(getAccountRecovery(owner.getSnapshot()), null);
    const history = await owner.readHistory(priorBank.accountId);
    assert.equal(history?.bankRevision, 0);
    assert.deepEqual(history?.paymentModes, priorBank.paymentModes);
    assert.equal(stats.peak, 1);
  } finally { await owner.close(); }
  assert.equal(rawVersion(path), 5);
}));


/** Test-only read after the exclusive owner closes. Compare the complete
 * posted rows and original creation evidence, not just derived balances. */
function immutableAccountEvidence(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return ['ledger_events', 'ledger_entries', 'account_create_operations', 'bank_create_evidence']
      .map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY 1').all());
  } finally { db.close(); }
}
function lifecycleCounts(path: string) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return ['bank_lifecycle_operations', 'bank_mode_identities', 'pending_account_create', 'pending_bank_lifecycle']
      .map(table => db.prepare('SELECT count(*) AS n FROM ' + table).get()?.n);
  } finally { db.close(); }
}

test('integrated populated V3 to V5 lifecycle preserves all posted and creation evidence through Cash and Bank management, mode changes, archive and restart', async () => fixture(async (open, stats, path) => {
  const v3 = createSyntheticAccountsOwner(open, clock);
  let cashId: string, cashZeroId: string, bankId: string, bankZeroId: string;
  try {
    assert.equal(await v3.initialize(), true);
    cashId = await save(v3, 'cash', '12.50', 'Cash');
    cashZeroId = await save(v3, 'cash', '', 'Zero Cash');
    bankId = await save(v3, 'bank', '-50.00', 'Signed Bank');
    bankZeroId = await save(v3, 'bank', '', 'Zero Bank');
    const oldHistory = await v3.readHistory(bankId);
    const old = shared(v3).value;
    assert.ok(oldHistory);
    assert.equal(getSavedBankModeTarget(oldHistory, old, old.revision), null);
    assert.equal(old.bankManagement, undefined);
    assert.equal(stats.opens, 1);
  } finally { assert.equal(await v3.close(), true); }
  assert.equal(stats.active, 0);
  assert.equal(rawVersion(path), 3);
  const before = immutableAccountEvidence(path);
  assert.equal(before[0].length, 2);
  assert.equal(before[1].length, 2);
  assert.equal(before[2].length, 4);
  assert.equal(before[3].length, 2);

  const v5 = createIsolatedV5SyntheticAccountsOwner(open, clock);
  let originalModeId: string, removedModeId: string;
  try {
    assert.equal(await v5.initialize(), true);
    const { runtime, management } = shared(v5);
    assert.equal(runtime.getSnapshot().rows?.length, 4);
    assert.equal(getAccountRecovery(v5.getSnapshot()), null);
    const originalCash = await v5.readHistory(cashId);
    const originalBank = await v5.readHistory(bankId);
    assert.ok(originalCash && originalBank);
    assert.equal(originalCash.balance.minorUnits, 1250);
    assert.equal(originalBank.balance.minorUnits, -5000);
    assert.equal(originalBank.bankRevision, 0);
    assert.equal(originalBank.movements.length, 1);
    originalModeId = originalBank.paymentModes[0].id;
    const staleBankSnapshot = runtime.getSnapshot();
    const staleBankTarget = getSavedBankModeTarget(originalBank, staleBankSnapshot, staleBankSnapshot.revision);
    assert.ok(staleBankTarget);

    // Cash mutation invalidates the shared list revision, even though Bank
    // metadata did not change. The old Bank intent cannot be submitted.
    const cashList = management.list.getSnapshot();
    const cash = cashList.read.model?.active.find(row => row.account.id === cashId);
    assert.ok(cash);
    const cashTarget = { row: cash, revision: cashList.revision };
    assert.equal(prepareCashManagementIntent(cashTarget, cashList, 'archive', ''), null);
    const cashRename = prepareCashManagementIntent(cashTarget, cashList, 'rename', '  Renamed Cash  ');
    assert.ok(cashRename);
    assert.equal(await management.manage(cashRename, cashList.revision), true);
    assert.equal(prepareSavedBankModeIntent(staleBankTarget, runtime.getSnapshot(), { kind: 'delete', modeId: originalModeId }), null);
    assert.equal(await runtime.manageBankPaymentMode({ kind: 'bank.mode.delete', accountId: bankId,
      expectedRevision: 0, modeId: originalModeId }, staleBankSnapshot.revision), false);

    async function applyMode(action: SavedModeAction) {
      const history = await v5.readHistory(bankId);
      const current = runtime.getSnapshot();
      assert.ok(history);
      const target = getSavedBankModeTarget(history, current, current.revision);
      assert.ok(target);
      const intent = prepareSavedBankModeIntent(target, current, action);
      assert.ok(intent);
      const write = runtime.manageBankPaymentMode(intent, current.revision);
      assert.equal(runtime.attachEditor(() => form('cash', '', 'Blocked')), null);
      assert.equal(await runtime.manageBankPaymentMode(intent, current.revision), false);
      assert.equal(await write, true);
      assert.deepEqual(runtime.getSnapshot().bankManagement, { status: 'settled', outcome: 'updated' });
      const updated = await v5.readHistory(bankId);
      assert.ok(updated);
      assert.deepEqual(updated.balance, originalBank!.balance);
      assert.deepEqual(updated.movements, originalBank!.movements);
      return updated;
    }
    const added = await applyMode({ kind: 'add', name: 'Second Card', modeKind: 'debitCard' });
    assert.equal(added.bankRevision, 1);
    assert.deepEqual(added.paymentModes.slice(0, -1), originalBank.paymentModes);
    removedModeId = added.paymentModes[1].id;
    assert.notEqual(removedModeId, originalModeId);
    const edited = await applyMode({ kind: 'edit', modeId: removedModeId, name: 'Second UPI', modeKind: 'upi' });
    assert.equal(edited.bankRevision, 2);
    assert.deepEqual(edited.paymentModes[1], { id: removedModeId, name: 'Second UPI', kind: 'upi' });
    const deleted = await applyMode({ kind: 'delete', modeId: removedModeId });
    assert.equal(deleted.bankRevision, 3);
    assert.deepEqual(deleted.paymentModes, originalBank.paymentModes);

    const list = runtime.getSnapshot();
    const bankRow = list.rows?.find(row => row.account.id === bankId);
    assert.ok(bankRow);
    const bankTarget = { row: bankRow, revision: list.revision };
    assert.equal(prepareBankManagementIntent(bankTarget, list, 'archive', ''), null);
    const bankRename = prepareBankManagementIntent(bankTarget, list, 'rename', 'Renamed Bank');
    assert.ok(bankRename);
    assert.equal(await runtime.manageBankMetadata(bankRename, list.revision), true);
    const afterRename = runtime.getSnapshot();
    const zeroBank = afterRename.rows?.find(row => row.account.id === bankZeroId);
    assert.ok(zeroBank);
    const archive = prepareBankManagementIntent({ row: zeroBank, revision: afterRename.revision }, afterRename, 'archive', '');
    assert.ok(archive);
    assert.equal(await runtime.manageBankMetadata(archive, afterRename.revision), true);

    const afterBank = management.list.getSnapshot();
    const zeroCash = afterBank.read.model?.active.find(row => row.account.id === cashZeroId);
    assert.ok(zeroCash);
    const archiveCash = prepareCashManagementIntent({ row: zeroCash, revision: afterBank.revision }, afterBank, 'archive', '');
    assert.ok(archiveCash);
    assert.equal(await management.manage(archiveCash, afterBank.revision), true);
    const final = runtime.getSnapshot();
    assert.ok(final.rows);
    assert.equal(final.rows.length, 4);
    const overview = buildAccountOverview(final.rows, 'INR', money => String(money.minorUnits));
    assert.deepEqual(overview.groups.flatMap(group => group.rows.map(row => row.id)).sort(), [bankId, cashId].sort());
    assert.equal(overview.summaries[0].total, '-3750');
    assert.equal(await v5.readHistory(cashZeroId), null);
    assert.equal(await v5.readHistory(bankZeroId), null);
    assert.deepEqual((await v5.readHistory(cashId))?.movements, originalCash.movements);
    assert.deepEqual((await v5.readHistory(bankId))?.movements, originalBank.movements);
    assert.equal((await v5.readHistory(bankId))?.bankRevision, 4);
    assert.equal(stats.opens, 2);
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await v5.close(), true); }

  assert.equal(rawVersion(path), 5);
  assert.deepEqual(immutableAccountEvidence(path), before);
  assert.deepEqual(lifecycleCounts(path), [5, 3, 0, 0]);
  const restarted = createIsolatedV5SyntheticAccountsOwner(open, clock);
  try {
    assert.equal(await restarted.initialize(), true);
    const { value, management } = shared(restarted);
    assert.equal(value.rows?.length, 4);
    assert.equal(value.rows?.find(row => row.account.id === bankZeroId)?.account.status, 'archived');
    assert.equal(management.list.getSnapshot().read.model?.archived[0]?.account.id, cashZeroId);
    assert.equal((await restarted.readHistory(cashId))?.account.name, 'Renamed Cash');
    const bank = await restarted.readHistory(bankId);
    assert.equal(bank?.account.name, 'Renamed Bank');
    assert.equal(bank?.balance.minorUnits, -5000);
    assert.equal(bank?.bankRevision, 4);
    assert.equal(bank?.paymentModes[0]?.id, originalModeId);
    assert.equal(bank?.paymentModes.some(mode => mode.id === removedModeId), false);
    assert.equal(getAccountRecovery(restarted.getSnapshot()), null);
    assert.equal(stats.peak, 1);
  } finally { assert.equal(await restarted.close(), true); }
  assert.deepEqual(immutableAccountEvidence(path), before);
  assert.deepEqual(lifecycleCounts(path), [5, 3, 0, 0]);
}));

for (const interruptedPhase of ['prepared', 'committed'] as const) {
  test('integrated saved mode ' + interruptedPhase + ' interruption recovers original identity across owner restart without another write', async () => fixture(async (open, stats, path) => {
    let armed = false, faults = 0;
    const initial = createIsolatedV5SyntheticAccountsOwner(async () => {
      const driver = await open();
      return { ...driver, async run(sql, params) {
        const target = interruptedPhase === 'prepared'
          ? sql.startsWith("UPDATE pending_bank_lifecycle SET phase='committed'")
          : sql.startsWith('DELETE FROM pending_bank_lifecycle WHERE');
        if (armed && target) { armed = false; faults++; throw new Error('Synthetic interrupted mode write'); }
        return driver.run(sql, params);
      } };
    }, clock);
    let cashId: string, bankId: string, originalModeId: string;
    try {
      assert.equal(await initial.initialize(), true);
      cashId = await save(initial, 'cash', '12.50', 'Cash');
      bankId = await save(initial, 'bank', '123.45', 'Bank');
      const { runtime, value } = shared(initial);
      const history = await initial.readHistory(bankId);
      assert.ok(history);
      originalModeId = history.paymentModes[0].id;
      const target = getSavedBankModeTarget(history, value, value.revision);
      assert.ok(target);
      const intent = prepareSavedBankModeIntent(target, value, { kind: 'add', name: 'Recovered Card', modeKind: 'debitCard' });
      assert.ok(intent);
      armed = true;
      assert.equal(await runtime.manageBankPaymentMode(intent, value.revision), true);
      assert.equal(faults, 1);
      assert.equal(runtime.getSnapshot().status, 'recovering');
      assert.equal(runtime.getSnapshot().bankRecovery?.status, 'unknown');
      assert.deepEqual(runtime.getSnapshot().bankManagement, { status: 'settled', outcome: 'uncertain' });
      assert.equal(runtime.attachEditor(() => form('cash', '', 'Blocked')), null);
      assert.equal(await runtime.manageBankPaymentMode(intent, runtime.getSnapshot().revision), false);
      await assert.rejects(initial.readHistory(cashId));
    } finally { assert.equal(await initial.close(), true); }

    const immutable = immutableAccountEvidence(path);
    assert.deepEqual(lifecycleCounts(path), interruptedPhase === 'prepared' ? [0, 1, 0, 1] : [1, 2, 0, 1]);
    const recovering = createIsolatedV5SyntheticAccountsOwner(open, clock);
    let recoveredModeId: string;
    try {
      assert.equal(await recovering.initialize(), true);
      const pending = shared(recovering);
      const state = pending.value.bankRecovery;
      assert.ok(state);
      assert.equal(state.status, interruptedPhase);
      assert.equal(state.command.kind, 'bank.mode.add');
      recoveredModeId = state.command.mode.id;
      assert.notEqual(recoveredModeId, originalModeId);
      assert.equal(state.command.mode.name, 'Recovered Card');
      assert.equal(state.command.expectedRevision, 0);
      const presented = getAccountRecovery(pending);
      assert.equal(presented?.lane, 'bank');
      assert.equal(presented?.status, interruptedPhase);
      assert.equal(pending.management.canManage(), false);
      assert.equal(pending.runtime.attachEditor(() => form('cash', '', 'Blocked')), null);
      assert.equal(await pending.runtime.manageCash({ kind: 'cash.rename', accountId: cashId, expectedName: 'Cash', name: 'Blocked' }, pending.value.revision), false);
      await assert.rejects(recovering.readHistory(bankId));
      let taps = 0;
      if (interruptedPhase === 'prepared') {
        assert.equal(dispatchAccountRecovery(recovering, pending, 'acknowledge', () => taps++), null);
        const resume = dispatchAccountRecovery(recovering, pending, 'resume', () => taps++);
        assert.ok(resume);
        assert.equal(dispatchAccountRecovery(recovering, pending, 'resume', () => taps++), null);
        assert.equal(await resume, true);
      }
      const committed = shared(recovering);
      assert.equal(committed.value.bankRecovery?.status, 'committed');
      assert.equal(dispatchAccountRecovery(recovering, committed, 'cancel', () => taps++), null);
      assert.equal(taps, interruptedPhase === 'prepared' ? 1 : 0);
      // Close again before acknowledgment. Startup must not replay or clear it.
    } finally { assert.equal(await recovering.close(), true); }

    assert.deepEqual(immutableAccountEvidence(path), immutable);
    assert.deepEqual(lifecycleCounts(path), [1, 2, 0, 1]);
    const final = createIsolatedV5SyntheticAccountsOwner(open, clock);
    try {
      assert.equal(await final.initialize(), true);
      const committed = shared(final);
      assert.equal(getAccountRecovery(committed)?.status, 'committed');
      let taps = 0;
      assert.equal(await dispatchAccountRecovery(final, committed, 'acknowledge', () => taps++), true);
      assert.equal(dispatchAccountRecovery(final, committed, 'acknowledge', () => taps++), null);
      assert.equal(taps, 1);
      const bank = await final.readHistory(bankId);
      assert.equal(bank?.bankRevision, 1);
      assert.equal(bank?.balance.minorUnits, 12345);
      assert.equal(bank?.movements.length, 1);
      assert.deepEqual(bank?.paymentModes.map(mode => mode.id), [originalModeId, recoveredModeId]);
      assert.equal((await final.readHistory(cashId))?.balance.minorUnits, 1250);
      assert.equal(getAccountRecovery(final.getSnapshot()), null);
      assert.equal(stats.peak, 1);
    } finally { assert.equal(await final.close(), true); }
    assert.equal(rawVersion(path), 5);
    assert.deepEqual(immutableAccountEvidence(path), immutable);
    assert.deepEqual(lifecycleCounts(path), [1, 2, 0, 0]);
  }));
}
