import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createAccountsRoot } from '../../src/platform/accounts/accounts-root';
import { createCashJournal } from '../../src/data/accounts/cash-journal';
import { CASH_JOURNAL_MIGRATIONS } from '../../src/data/sqlite/cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver, type SqliteValue } from '../../src/data/sqlite/database';
import type { CashCreateCommand } from '../../src/domain/accounts/cash/create-command';
import type { CashFormContext } from '../../src/features/accounts/groups/cash/cash-form';

// Desktop process-death acceptance only. No app route, native driver or real data.
const prefix = 'tk-cash-process-';
const filename = 'synthetic-cash-v2.db';
const workerFlag = '--cash-process-worker';
const cases = [
  ['before-stage', 'empty', 0], ['stage-insert', 'empty', 0], ['stage-commit', 'prepared', 0],
  ['account-insert', 'prepared', 0], ['event-insert', 'prepared', 0], ['entry-insert', 'prepared', 0],
  ['receipt-insert', 'prepared', 0], ['marker-update', 'prepared', 0], ['financial-commit', 'committed', 1],
  ['list-refreshed', 'committed', 1], ['ack-delete', 'committed', 1], ['ack-commit', 'empty', 1],
  ['cancel-delete', 'prepared', 0], ['cancel-commit', 'empty', 0],
  ['rename-update', 'empty', 1], ['rename-commit', 'empty', 1],
  ['archive-update', 'empty', 1], ['archive-commit', 'empty', 1],
] as const;
type Cut = typeof cases[number][0];
type Database = ReturnType<typeof createSqliteDatabase>;
type Root = ReturnType<typeof createAccountsRoot>;
const inputFor = (cut: Cut): CashCreateCommand => ({ kind: 'cash', name: 'Synthetic Cash Process', currency: 'INR',
  openingAmount: cut.startsWith('archive-') ? '0.00' : '12.34', effectiveDate: '2026-12-07', accountId: 'process-cash',
  operationKey: 'process-create', opening: cut.startsWith('archive-') ? null : {
    eventId: 'process-event', entryId: 'process-entry', operationKey: 'process-opening', recordedAt: '2026-12-07T12:00:00.000Z',
  } });

function driver(path: string): SqliteDriver {
  const db = new DatabaseSync(path);
  return { exec: async sql => { db.exec(sql); },
    first: async <T>(sql: string, params: readonly SqliteValue[]) => (db.prepare(sql).get(...params) ?? null) as T | null,
    all: async <T>(sql: string, params: readonly SqliteValue[]) => db.prepare(sql).all(...params) as T[],
    run: async (sql, params) => ({ changes: Number(db.prepare(sql).run(...params).changes) }), close: async () => { db.close(); } };
}
function ready(root: Root) {
  const state = root.getSnapshot(); assert.equal(state.status, 'ready'); assert.ok(state.runtime); return state.runtime;
}
function recovery(root: Root) {
  const state = root.getSnapshot(); assert.ok(state.status === 'ready' || state.status === 'recovering'); assert.ok(state.recovery); return state.recovery;
}
async function counts(db: Database) {
  return db.read(async session => Promise.all(['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations', 'pending_cash_create'].map(async table =>
    (await session.first<{ n: number }>('SELECT count(*) AS n FROM ' + table, []))?.n)));
}

async function runWorker(path: string, cut: Cut) {
  // Refuse any existing or non-reserved fixture; never operate on a supplied app database.
  assert.ok(cases.some(row => row[0] === cut));
  assert.equal(basename(path), filename);
  const directory = realpathSync(dirname(path));
  assert.equal(dirname(directory), realpathSync(tmpdir()));
  assert.ok(basename(directory).startsWith(prefix));
  assert.equal(existsSync(path), false);
  function checkpoint(point: Cut) {
    if (point !== cut) return;
    writeSync(1, 'checkpoint:' + point + '\n');
    process.kill(process.pid, 'SIGKILL');
    throw Error('Expected process termination');
  }
  let onCommit: Cut | null = null;
  const db = createSqliteDatabase(async () => {
    const base = driver(path);
    return { ...base, exec: async sql => {
      await base.exec(sql);
      if (sql === 'COMMIT' && onCommit) { const point = onCommit; onCommit = null; checkpoint(point); }
      if (sql === 'ROLLBACK') onCommit = null;
    }, run: async (sql, params) => {
      const result = await base.run(sql, params);
      if (sql.startsWith('INSERT INTO pending_cash_create')) { onCommit = 'stage-commit'; checkpoint('stage-insert'); }
      else if (sql.startsWith('INSERT INTO accounts(')) { onCommit = 'financial-commit'; checkpoint('account-insert'); }
      else if (sql.startsWith('INSERT INTO ledger_events(')) checkpoint('event-insert');
      else if (sql.startsWith('INSERT INTO ledger_entries(')) checkpoint('entry-insert');
      else if (sql.startsWith('INSERT INTO account_create_operations(')) checkpoint('receipt-insert');
      else if (sql.startsWith("UPDATE pending_cash_create SET phase='committed'")) checkpoint('marker-update');
      else if (sql.startsWith('DELETE FROM pending_cash_create')) {
        const cancel = sql.includes("phase='prepared'");
        onCommit = cancel ? 'cancel-commit' : 'ack-commit'; checkpoint(cancel ? 'cancel-delete' : 'ack-delete');
      } else if (sql.startsWith('UPDATE accounts SET name=')) { onCommit = 'rename-commit'; checkpoint('rename-update'); }
      else if (sql.startsWith('UPDATE accounts SET status=')) { onCommit = 'archive-commit'; checkpoint('archive-update'); }
      return result;
    } };
  }, CASH_JOURNAL_MIGRATIONS);
  const input = inputFor(cut);
  const root = createAccountsRoot(() => db, 'journal');
  if (cut.startsWith('cancel-')) {
    await createCashJournal(db).stage(input);
    assert.equal(await root.initialize(), true);
    assert.equal(await root.recoverCash('cancel', recovery(root)), true);
  } else {
    assert.equal(await root.initialize(), true); checkpoint('before-stage');
    const context: CashFormContext = { group: 'cash', draft: { name: input.name, currency: input.currency, openingAmount: input.openingAmount },
      formRevision: 1, moneyRevision: 0, allowedCurrencies: ['INR'], interactionReady: true };
    const runtime = ready(root); const editor = runtime.attachEditor('process-editor', { readContext: () => context,
      prepareIdentity: () => ({ accountId: input.accountId, operationKey: input.operationKey, effectiveDate: input.effectiveDate, opening: input.opening }) });
    assert.ok(editor); assert.equal(await editor.save(context), true); assert.equal(editor.getSnapshot()?.status, 'saved'); checkpoint('list-refreshed');
    assert.equal(editor.release(), true); assert.equal(await root.recoverCash('acknowledge', recovery(root)), true);
    const current = ready(root); const revision = current.list.getSnapshot().revision;
    if (cut.startsWith('rename-')) await current.manage({ kind: 'cash.rename', accountId: input.accountId, expectedName: input.name, name: 'Renamed synthetic Cash' }, revision);
    if (cut.startsWith('archive-')) await current.manage({ kind: 'cash.archive', accountId: input.accountId, expectedName: input.name }, revision);
  }
  await root.close();
  throw Error('Checkpoint not reached');
}

if (process.argv[2] === workerFlag) {
  void runWorker(process.argv[3], process.argv[4] as Cut).catch(error => { console.error(error); process.exitCode = 75; });
} else {
  for (const [cut, phase, accountCount] of cases) test('process death: ' + cut, { timeout: 30000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), prefix)); const path = join(dir, filename);
    const input = inputFor(cut);
    const db = createSqliteDatabase(async () => driver(path), CASH_JOURNAL_MIGRATIONS);
    const root = createAccountsRoot(() => db, 'journal');
    try {
      // Preserve the invoking tsx loader in the repository test:data lane.
      const child = spawnSync(process.execPath, [...process.execArgv, process.argv[1], workerFlag, path, cut], { encoding: 'utf8', timeout: 20000 });
      assert.ifError(child.error); assert.equal(child.stdout.trim(), 'checkpoint:' + cut, child.stderr);
      assert.equal(child.stderr.replace(/^.*ExperimentalWarning.*(?:\r?\n|$)/gm, '').replace(/^.*Use .*trace-warnings.*(?:\r?\n|$)/gm, '').trim(), '');
      // Preserve actual process death on Windows; a child error uses distinct status 75.
      assert.deepEqual({status: child.status, signal: child.signal}, process.platform === 'win32' ?
        {status: 1, signal: null} : {status: null, signal: 'SIGKILL'});
      assert.equal(await root.initialize(), true);
      const ledgerCount = input.opening ? accountCount : 0;
      const pending = phase === 'empty' ? 0 : 1;
      assert.deepEqual(await counts(db), [accountCount, ledgerCount, ledgerCount, accountCount, pending]);
      if (phase !== 'empty') {
        assert.equal(root.getSnapshot().status, 'recovering'); assert.equal(root.getSnapshot().runtime, null);
        assert.equal(recovery(root).status, phase);
        assert.equal(root.getRecoveryBlocked(), false);
        assert.equal(await root.recoverCash('inspect', recovery(root)), true);
        assert.deepEqual(await counts(db), [accountCount, ledgerCount, ledgerCount, accountCount, pending]);
        if (phase === 'prepared' && cut === 'cancel-delete') {
          assert.equal(await root.recoverCash('cancel', recovery(root)), true);
        } else {
          if (phase === 'prepared') assert.equal(await root.recoverCash('resume', recovery(root)), true);
          assert.equal(await root.recoverCash('cancel', recovery(root)), false);
          assert.equal(await root.recoverCash('acknowledge', recovery(root)), true);
        }
      }
      const expectedCount = accountCount || (phase === 'prepared' && cut !== 'cancel-delete') ? 1 : 0;
      const expectedLedger = input.opening ? expectedCount : 0;
      assert.deepEqual(await counts(db), [expectedCount, expectedLedger, expectedLedger, expectedCount, 0]);
      const read = ready(root).list.getSnapshot().read;
      assert.ok(read.model);
      assert.equal(read.model.active.length + read.model.archived.length, expectedCount);
      if (expectedCount) {
        const archived = cut === 'archive-commit';
        const row = (archived ? read.model.archived : read.model.active)[0];
        assert.ok(row); assert.equal(row.account.id, input.accountId);
        assert.equal(row.account.name, cut === 'rename-commit' ? 'Renamed synthetic Cash' : input.name);
        assert.equal(row.account.status, archived ? 'archived' : 'active');
        assert.equal(row.balance.minorUnits, input.opening ? 1234 : 0);
        if (!archived) {
          const history = await root.readCashHistory(input.accountId);
          assert.equal(history?.balance.minorUnits, row.balance.minorUnits); assert.equal(history?.movements.length, expectedLedger);
        }
        await assert.rejects(createCashJournal(db).stage(input));
        assert.deepEqual(await counts(db), [1, expectedLedger, expectedLedger, 1, 0]);
      }
    } finally { await root.close(); await db.close(); rmSync(dir, { recursive: true, force: true }); }
  });
}
