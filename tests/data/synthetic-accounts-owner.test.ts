import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import { createSyntheticAccountsOwner, createIsolatedV5SyntheticAccountsOwner } from '../../src/platform/accounts/synthetic-accounts-owner';
import { createGuardedSharedAccountDatabase, createGuardedSharedV4AccountDatabase, createGuardedSharedV5AccountDatabase } from '../../src/data/sqlite/account-upgrade';
import { createSharedAccountJournal, createSharedV4AccountJournal, createSharedV5AccountJournal } from '../../src/data/accounts/shared-account-journal';
import { createBankLifecycleJournal } from '../../src/data/accounts/bank-lifecycle-journal';
import { prepareBankManagementIntent } from '../../src/features/accounts/bank-management-intent';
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
