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
import { createSyntheticAccountsOwner } from '../../src/platform/accounts/synthetic-accounts-owner';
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
    assert.equal(await owner.recoverLegacy('cancel', pending.recovery), true);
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
